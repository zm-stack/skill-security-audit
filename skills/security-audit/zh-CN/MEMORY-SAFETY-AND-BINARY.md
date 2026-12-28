# 内存安全、二进制与内核猎捕（Memory Safety, Binary, and Kernel Hunting）
Signals: unsafe\b, ptr\b, memcpy\b, memmove\b, malloc\b, free\s*\(, ffi\b, *extern "C", strcpy\b, sizeof\b, reinterpret_cast\b, transmute\b, \*mut\b, \*const\b, cgo\b
Path signals: \.(c|cc|cpp|cxx|h|hh|hpp|hxx)$, (^|/)(ffi|sys|native|kernel)/

#### 何时使用本文件（When to use this file）

当目标在内存不安全或特权上下文中处理不可信字节时，使用本文件：C/C++/Objective-C、Rust `unsafe`、FFI、内核模块和驱动、解析器与解码器、网络守护进程、固件、二进制加载器、语言运行时和 JIT。协议授权和状态机逻辑用 `PROTOCOLS-RPC-AND-MESSAGING.md`；本文件处理进程完整性、内存安全、ABI 边界和加载器行为。

从 Phase 1 中挑选相关的类，大型目标按解析器、分配器/生命周期、FFI、并发、加载器、运行时或特权接口来拆分。

## 核心纪律（Core discipline，包含进该领域每个 agent 的提示词）

```
- Re-derive every bound and lifetime from attacker-controlled inputs and all callers. Validate against the worst accepted case, not a typical test vector.
- A panic, sanitizer finding, or crash proves a defect only when a realistic untrusted input reaches it. Do not infer memory corruption, code execution, or shared availability impact from a label alone.
- Validate in a local harness with sanitizers, deterministic concurrency tests, existing fuzz targets, and debugger-assisted fault classification. Stop after proving the violated invariant and observable impact; do not develop post-corruption techniques.
- Assembly, JIT code, custom allocators, intra-object accesses, and foreign libraries can escape sanitizer coverage. Identify which relevant instructions are instrumented.
- Classify as `confirmed` only after source evidence and bounded local validation establish the defect and effect. Use `needs_validation` when ABI, allocator, architecture, feature, deployment, or reachability facts remain unknown.
```

## 边界、整数与表示攻击类（Bounds, integer, and representation attack classes）(subagent_type: `general`)
Signals: memcpy, memmove, strcpy, strncpy, sprintf, sizeof, overflow, wrapping, checked_add, as_ptr, uninit

**越界读取或写入（Out-of-bounds read or write）**
长度、偏移、索引或终结符在缺少正确边界的情况下到达固定或已分配的缓冲区。在前缀、对齐、填充和终结符之后重新计算可用的余量。同时检查源和目的的容量，以及是否在信任声明长度之前就读取了短输入。

**整数上溢、下溢、截断与符号问题（Integer overflow, underflow, truncation, and signedness）**
审查分配、复制、循环、索引和指针操作之前受攻击者控制的算术。高命中的模式包括 `b > a` 时的 `a - b`、`count * element_size`、接近类型最大值的加法、负值转换为无符号、64 位长度收窄到 32 位字段，以及 `-1` 之类哨兵值变成巨大尺寸。确认后续使用的是哪个带检查的表示。

**单位与指针深度混淆（Unit and pointer-depth confusion）**
代码混用了字节、元素、码元、页、字、线上传输单位或嵌套的指针元素大小。比较解析、校验、分配、API 边界和复制处的单位。使用与分配相同的错误单位的边界检查仍然是错的。

**未初始化或部分初始化的数据（Uninitialized or partially initialized data）**
缓冲区、填充、结构体字段或向量容量在初始化之前被返回、比较、哈希、序列化或跨信任边界传递。要求可观察的消费者和现实的输出长度；仅栈上分配本身不构成泄露。

## 生命周期、类型与并发攻击类（Lifetime, type, and concurrency attack classes）(subagent_type: `general`)
Signals: free, unsafe, mutex, atomic, refcount, retain, static_cast, dynamic_cast, transmute

**释放后使用、过时视图与双重释放（Use-after-free, stale view, and double free）**
所有者被释放，而回调、等待队列、定时器、迭代器、借用切片或缓存的裸指针仍能使用它们。审查每条错误、取消、关闭和重分配路径。对于内嵌的通知锚点，每条释放路径都必须排空或分离所有观察者。

**类型混淆与无效向下转型（Type confusion and invalid downcast）**
标签、虚表、联合体判别式、对象种类或外部句柄的检查方式与随后读取的表示不一致。寻找未检查的动态转型、复用后的过时标签，以及校验过的元素与消费的元素不一致的序列化类型。在本地确认一次错误类型的读或写，不把测试扩展到被违反的不变式之外。

**引用计数与所有权竞态（Reference-count and ownership races）**
非原子的 retain/release、先检查后无锁使用、或跨线程的所有权不一致，可能在访问期间释放或篡改对象。对同一把锁和所有权规则，比较快速路径、错误路径、关闭路径和兼容路径。

**共享状态竞态与 TOCTOU（Shared-state races and TOCTOU）**
并发的解析器流、全局缓存、惰性初始化、信号处理器和资源拆除可能使先前确立的边界、策略或指针失效。用可重复的本地调度、屏障或线程 sanitizer 验证竞态；没有安全相关状态转换的假想交错仍是 `needs_validation`。

**锁序、死锁与饥饿（Lock-order, deadlock, and starvation）**
外部可达的操作以不一致的顺序获取锁，或跨回调和阻塞 I/O 持有锁。只有当有界输入能停止共享进展时才在可用性下报告；否则记录为待修复的并发缺陷。

## FFI 与 ABI 攻击类（FFI and ABI attack classes）(subagent_type: `general`)
Signals: ffi, extern, cgo, repr, c_char, cstr, cstring, jni, napi, bindgen

**指针-长度与所有权契约不匹配（Pointer-length and ownership contract mismatch）**
调用方与被调方对谁分配、释放、固定或修改缓冲区、指针有效期多长、长度是字节还是元素意见不一致。追踪每个 `extern`、CGo/JNI/Python/原生绑定和生成包装器的两侧。检查 null、零长度、别名和回调保留。

**布局、对齐与枚举不一致（Layout, alignment, and enum disagreement）**
外部代码接收的结构体、位域、打包记录、回调签名、整数宽度、枚举或调用约定随架构或构建标志而不同。验证 `repr`、打包、对齐、字节序和 ABI 特定的类型。仓库内的声明不匹配可以在本地确认；不透明的外部实现需要 `needs_validation`。

**展开、异常与线程亲和违规（Unwind, exception, and thread-affinity violations）**
异常或 panic 跨越了禁止展开的 ABI、回调在拆除之后运行，或要求单一运行时线程的 API 在别处被调用。审查错误转换和取消。在赋予影响之前确认进程是中止还是状态被破坏。

## 二进制加载与运行时攻击类（Binary loading and runtime attack classes）(subagent_type: `general`)
Signals: dlopen, loadlibrary, plugin, elf, relocation, jit, mmap

**库、插件与可执行文件搜索顺序信任（Library, plugin, and executable search-order trust）**
特权进程从较低信任主体可写的路径加载库、插件、运行时镜像或辅助程序，或通过受攻击者影响的工作目录或环境解析裸名称。把预期的安装所有权与每条回退和兼容搜索路径进行比较。用户向自己的进程加载自己的插件不构成边界违反。

**缺失工件身份或签名绑定（Missing artifact identity or signature binding）**
加载器校验了一个文件或元数据记录，却映射了另一个镜像，因为路径解析、文件替换、架构切片或内嵌资源没有绑定到该检查。供应渠道的真实性属于 `SUPPLY-CHAIN-AND-RELEASE.md`；本类覆盖"校验到映射"之间的本地缺口。

**畸形二进制元数据与重定位处理（Malformed binary metadata and relocation handling）**
偏移、计数、节、重定位、符号、字节码或调试元数据在范围、重叠和表示检查之前就被信任。用有界的本地夹具和 sanitizer 测试解析器。把内存破坏与被安全拒绝的畸形文件区分开。

**JIT 与生成代码不一致（JIT and generated-code consistency）**
验证器、解释器、优化器和生成代码对类型、边界、副作用或生命周期意见不一致。用相同的本地输入对比优化与未优化路径。确认进程完整性层面的效果；停留在语言语义之内的输出差异不是发现项。

**卸载、重载与拆除安全（Unload, reload, and teardown safety）**
存活的函数指针、回调、工作线程或数据视图在模块卸载或运行时重置之后仍然存在。像审查启动一样仔细地审查关闭和加载失败的清理。

## 内核与特权接口攻击类（Kernel and privileged-interface attack classes）(subagent_type: `general`)
Signals: ioctl, copy_from_user, copy_to_user, syscall, kernel, driver

**用户复制边界与重复读取（User-copy bounds and repeated reads）**
系统调用、ioctl、驱动或内核解析器从用户内存得出一个可信事实，然后再次读取同一可变地址。一次性复制完整请求，或重新校验后续的副本。同时审计每个用户复制原语上的大小、方向和访问检查。

**特权对象生命周期与分发一致性（Privileged object lifecycle and dispatch consistency）**
外部可达的对象 retain/release 不平衡、拆除时未排空观察者、选择器/表索引未检查，或重复的兼容路径遗漏了某个守卫。逐条对比每个分发和释放路径。

**授权不足的强力接口（Under-authorized powerful interfaces）**
设备节点、管理 socket、辅助程序或管理 API 校验了形状，却没有校验调用者对该资源的权限。确立实际的接口所有权和可达性；仓库之外的权限或沙箱策略使之为 `needs_validation`。

## 更多攻击类（More attack classes）(subagent_type: `general`)

**启动阶段验证、版本下限与度量（Boot-stage verification, version floor, and measurement）**
Signals: bootloader, firmware, rollback, measur, tpm, secure_boot
启动阶段的每一次控制权转移，包括恢复、回退槽位和可选组件路径：该阶段必须用未撤销的密钥验证、与硬件保护的单调状态中的版本下限比较、并对确切执行的字节做度量；任何错误都必须使启动停止。

**总线请求者窗口与设备写入的描述符（Bus requester windows and device-written descriptors）**
Signals: iommu, dma, descriptor, mmio, pcie
编程总线转换表或寄存器窗口、或从设备写入的描述符读取地址和长度的驱动与固件代码：每个请求者在使能之前和每次复位之后都必须有默认拒绝的有界窗口；设备提供的值必须做无截断的范围检查。

**硬件密钥命令策略（Hardware-backed key command policy）**
Signals: keystore, secure_element, trustzone, tee, hsm, pkcs11
安全元件、可信应用和密钥库的命令 handler：根密钥必须不可导出；每个句柄必须检查调用者身份、对象类型和生命周期状态；导入的包装密钥必须经过认证并绑定到单一用途；一个密钥不得服务于两种派生用途。

**外部控制的格式串（Externally controlled format string）**
Signals: printf, sprintf, snprintf, vsnprintf, syslog
对变参格式化、系统日志或日志函数的每一次调用，以及把某个参数转发为格式的每个包装器：格式必须是常量或经过审查的目录项。来自输入、对端或翻译文件的文本只能出现在数据参数中。

**双重释放与无效释放（Double free and invalid deallocation）**
Signals: free, kfree, dealloc, release, cleanup
错误标签、取消、重试和关闭路径上的每一次释放调用：每次分配必须有唯一的释放所有者，句柄在转移后必须清空或标记为已移动，释放必须使用同一运行时的匹配分配器，作用于原始基指针。

**特权命令形状与版本校验（Privileged command shape and version validation）**
Signals: ioctl, syscall, netlink, reserved, copy_from_user
每个系统调用、ioctl、netlink 或驱动命令 handler：未知标志、非零的保留字段或尾部字节、以及低于已知最小值的声明大小，都必须在分发之前拒绝。原生与兼容入口必须转换为单一规范请求，由单一验证器检查。

**最终操作处的命名空间与对象所有权（Namespace and object ownership at the final operation）**
Signals: capable, ns_capable, setuid, user_ns, cap_sys_admin
每个设备、ioctl、管理 socket 和 setuid 辅助操作中的权限检查：必须针对拥有目标对象的命名空间评估权限，而不是调用者自己的命名空间，然后再检查具体对象的所有权。仅凭 capability 或一次成功的 open 不构成授权。

**转发给设备的长度（Lengths forwarded to a device）**
Signals: dma, firmware, mailbox, doorbell, ring
handler 转发给硬件、固件或共享设备缓冲区的长度、计数和地址：每一个都必须对照映射或分配区域的大小检查，使用内核持有的请求副本，而不是调用者或设备事后可以更改的值。

**端点创建模式与次级命令（Endpoint creation mode and secondary commands）**
Signals: mknod, debugfs, sysfs, umask, chmod
代码创建设备节点、调试文件或管理 socket 处给定的 mode、owner 和 group：必须只允许预期的调用者。同一端点上的调试和兼容命令必须应用与主命令相同的授权检查。

**变参调用与绑定版本漂移（Variadic calls and binding version drift）**
Signals: ffi, variadic, ctypes, cgo, bindgen
对变参外部函数的调用，以及手写或从头文件生成的绑定：每个变参参数必须转换为被调方读取的确切提升类型。布局断言或版本检查必须把声明绑定到所链接的库版本。

**WebAssembly 宿主边界（WebAssembly host boundary）**
Signals: wasm, wasi, preopen, import_object, host_function
WebAssembly 嵌入器的导入链接器、预打开目录和每个宿主函数：导入必须来自显式允许清单；来宾偏移和长度必须用防溢出算术对照当前内存大小做范围检查；句柄和表项必须对照发起调用的实例校验。

**来宾可达的特权表面（Guest-reachable privileged surface）**
Signals: seccomp, virtio, vhost, hypervisor, broker
系统调用过滤器的定义、虚拟设备与共享文件系统清单、以及 broker 方法表：过滤器必须默认拒绝、检查架构和替代 ABI 编号、比较全宽参数；设备必须是最小所需；broker 必须拒绝未知方法，并对每个批次项按解码后的内容授权。

## 通用手法（Universal moves，适用于以上全部）

- 审查同一"源到汇"形状的修复和重复路径。某个调用者、架构、协议角色、特性开关或兼容路径中的检查不保护它的兄弟。
- 为每个解析器或 FFI 边界建一张表：接受的长度/类型、检查的表示、分配所有者、消费者、线程和拆除。多数原生发现项就是这张表里的某处不一致。
- 使用现成语料和本地生成的小型边界夹具。保存确切的 sanitizer/运行时输出和触发它的输入属性；避免大量资源消耗和任何在线目标。

## 验证规则（Validation rules，在此报告任何发现项之前适用）

1. 确立现实的不可信入口和违反边界、类型、生命周期、ABI、并发、加载器或权限不变式的确切操作。
2. 对可观察的效果分类：无效读、无效写、过时别名、错误对象、未初始化输出、未授权的镜像加载、死锁或安全的进程终止。不得声称比观察到的更强的影响。
3. 运行重现该效果所需的最窄本地 harness、既有测试、sanitizer 或 fuzzer。验证出错操作的 sanitizer 覆盖，并记录架构/构建条件。
4. 并发问题使用确定性调度或 sanitizer 追踪。二进制加载要证明被校验的身份与被映射的身份不同，并点名较低信任的写入者。
5. 只有带着确切的输入、源码轨迹和观察到的结果才返回 `confirmed` 发现项。带着具体未解决的可达性、ABI、构建、部署或运行时事实返回 `needs_validation`，并陈述所需的有界检查。
