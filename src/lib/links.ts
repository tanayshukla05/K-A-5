/**
 * Links directory for the LINKS page.
 *
 * To add a link, append one entry to the array below — the page, its
 * numbering, and the count update automatically:
 *
 *   { label: 'My Website', url: 'https://example.com', note: 'optional note' }
 *
 * `note` is optional. Rows are numbered in array order (LINK 01, 02, …).
 * Every row opens in a new tab.
 */

export type ArchiveLink = {
  label: string
  url: string
  note?: string
  logo?: string
  /** Which custom visual treatment this row uses; see its matching CSS class. */
  variant?: 'seal' | 'stencil' | 'terminal' | 'tactical'
    | 'gothic' | 'goodboy' | 'acid' | 'typewriter' | 'holo' | 'arcade'
    | 'wreck' | 'glitch' | 'friendly' | 'prism'
    | 'neural' | 'grimoire' | 'bbs' | 'detonate' | 'apex' | 'modules'
    | 'signal' | 'specimen' | 'blueprint' | 'onion'
    | 'drive' | 'beacon'
    | 'subvault' | 'crate' | 'void' | 'darkroom' | 'catalog'
    | 'cipher' | 'relay' | 'shelf' | 'portal'
    | 'trapdoor' | 'forum' | 'lantern' | 'zipper' | 'chronicle'
    | 'redacted'
    | 'spectrum'
    | 'pick'
    | 'cred'
    | 'gdb'
    | 'cve'
    | 'av'
    | 'rust'
    | 'aes'
    | 'sc'
    | 'bolus'
    | 'thm'
    | 'nim'
    | 'rustic'
    | 'defcon'
    | 'net'
    | 'dotnet'
    | 'pic'
    | 'clickonce'
    | 'corelan'
    | 'a13xp0p0v'
    | 'maxwell-dulin'
    | 'capt-meelo'
    | 'doar-e'
    | 'hex-rays'
    | 'secret-club'
    | 'zerozero-sec'
    | 'wetw0rk'
    | 'malpedia'
    | 'ka5'
    | 'ascii'
    | 'evasion-dossier'
    | 'shellcode-analysis'
    | 'serpent'
    | 'abyss'
    | 's12'
    | 'cyberap'
    | 'whisper'
    | 'notrack'
    | 'lira-mirror'
    | 'n17-vault'
    | 'poc-index'
    | 'executioner'
    | 'kittysploit'
    | 'notepad-cve'
    | 'tradecraft-garden'
    | 'research-profile'
    | 'spotlight-sploitus'
    | 'spotlight-michal'
    | 'spotlight-konata'
    | 'spotlight-ratandroid'
    | 'spotlight-cybermeowfia'
    | 'spotlight-poc-github'
    | 'spotlight-trickest-cve'
    | 'spotlight-google-security'
    | 'spotlight-pocindex-repo'
}

export const LINKS: ArchiveLink[] = [
  {
    label: 'Onion Mirror',
    url: 'https://digdig2nugjpszzmqe5ep2bk7lqfpdlyrkojsx2j6kzalnrqtwedr3id.onion/',
    note: 'This archive as a Tor hidden service — open via Tor Browser',
    variant: 'onion',
  },
  {
    label: 'LinkedIn',
    url: 'https://www.linkedin.com/in/tanay-shukla-23198a334/',
    note: 'Pandit Tanay Shukla Ji Maharaj',
    variant: 'seal',
  },
  {
    label: 'Play IGI',
    url: 'https://playigi.com/',
    note: 'Project I.G.I. in the browser',
    variant: 'stencil',
  },
  {
    label: 'GitHub',
    url: 'https://github.com/tanayshukla05',
    note: 'tanayshukla05',
    variant: 'terminal',
  },
  {
    label: 'K-A-5',
    url: 'https://k-a-5.vercel.app/',
    note: 'Knowledge Archive · Vercel deployment',
    variant: 'ka5',
  },
  {
    label: 'ASCII Magic',
    url: 'https://www.ascii-magic.com/',
    variant: 'ascii',
  },
  {
    label: 'RCWS v5',
    url: 'https://github.com/wildcard1719/RCWS_v5',
    note: '3D-printed remote weapon system — STEP files + design handbook',
    variant: 'tactical',
  },
  {
    label: 'MaleficentVM',
    url: 'https://github.com/winsecurity/MaleficentVM',
    note: 'Practice VM for malware development',
    variant: 'gothic',
  },
  {
    label: 'GOODBOY',
    url: 'https://github.com/F2u0a0d3/goodboy-framework',
    note: '15-stage Rust malware course — red builds, blue detects, 0/76 VT',
    variant: 'goodboy',
  },
  {
    label: 'RABIDS',
    url: 'https://github.com/atiilla/RABIDS',
    note: 'Modular malware framework for adversary simulation',
    variant: 'acid',
  },
  {
    label: 'Malware Lab',
    url: 'https://maldev.nl/posts/malware-lab/',
    note: 'maldev.nl — building a malware analysis lab',
    variant: 'typewriter',
  },
  {
    label: 'Malpedia Library',
    url: 'https://malpedia.caad.fkie.fraunhofer.de/library',
    note: 'Malware family and threat actor reference library',
    variant: 'malpedia',
  },
  {
    label: 'ZYGRAX',
    url: 'https://github.com/Ar1sto/zygrax',
    note: 'Malware-dev templates — C2, droppers, loaders, stage-0',
    variant: 'holo',
  },
  {
    label: 'PWNEXE',
    url: 'https://github.com/napstar/PWNEXE',
    note: 'napstar — modular Windows malware framework',
    variant: 'arcade',
  },
  {
    label: 'PWNEXE',
    url: 'https://github.com/vsa77/PWNEXE',
    note: 'vsa77 — modular Windows malware framework',
    variant: 'wreck',
  },
  {
    label: 'pupy',
    url: 'https://github.com/n1nj4sec/pupy',
    note: 'Cross-platform C2 and post-exploitation framework',
    variant: 'glitch',
  },
  {
    label: 'Boot.dev',
    url: 'https://www.boot.dev/',
    note: 'Backend and CS courses — learn to code the hard way',
    variant: 'friendly',
  },
  {
    label: 'TNKR.AI',
    url: 'https://tnkr.ai/explore',
    note: 'AI experiment explorer',
    variant: 'prism',
  },
  {
    label: 'Z.AI',
    url: 'https://z.ai/',
    note: 'AI chat and model platform',
    variant: 'neural',
  },
  {
    label: 'HackTricks',
    url: 'https://hacktricks.wiki',
    note: 'The pentesting methods bible',
    variant: 'grimoire',
  },
  {
    label: 'PHRACK',
    url: 'https://phrack.org/',
    note: 'Legendary hacker e-zine — exploit craft since 1985',
    variant: 'bbs',
  },
  {
    label: 'Windows RCE',
    url: 'https://github.com/smgorelik/Windows-RCE-exploits/tree/master/Web/Javascript',
    note: 'Archive of Windows RCE exploits — web/JavaScript section',
    variant: 'detonate',
  },
  {
    label: 'Brute Ratel',
    url: 'https://bruteratel.com/',
    note: 'Commercial red-team C2 — the badger',
    variant: 'apex',
  },
  {
    label: 'C4 KIT',
    url: 'https://github.com/paranoidninja/Brute-Ratel-C4-Community-Kit',
    note: 'Community extensions for Brute Ratel C4',
    variant: 'modules',
  },
  {
    label: 'Shannon AI',
    url: 'https://shannon-ai.com',
    note: 'Frontier red-team lab for LLM safety',
    variant: 'signal',
  },
  {
    label: 'VX-Underground',
    url: 'https://vx-underground.org/',
    note: 'The largest public collection of malware source code and samples',
    variant: 'specimen',
  },
  {
    label: 'cocomelonc',
    url: 'https://cocomelonc.github.io/',
    note: 'Malware dev research blog — injection, evasion, crypto, Linux hacking',
    variant: 'blueprint',
  },
  {
    label: 'Google Drive',
    url: 'https://drive.google.com/drive/folders/12Mvq6kE2HJDwN2CZhEGWizyWt87YunkU',
    note: 'Shared Drive folder — files & resources',
    variant: 'drive',
  },
  {
    label: 'xbz0n.sh',
    url: 'https://xbz0n.sh/blog/mythic-c2-early-bird-defender-evasion',
    note: 'Mythic C2 + EarlyBird APC injection — full Defender evasion walkthrough',
    variant: 'beacon',
  },
  {
    label: 'MEGA Subvault',
    url: 'https://mega.nz/folder/HldHkSJD#jYRQtC67Ibsg36J4yOdwVA/folder/C4VwQTob',
    note: 'MEGA folder — nested subfolder inside',
    variant: 'subvault',
  },
  {
    label: 'MEGA Crate',
    url: 'https://mega.nz/folder/BX5SBKrY#Qw4AcfRRYMwheNDdrRlkkw',
    note: 'MEGA folder — shared files',
    variant: 'crate',
  },
  {
    label: 'Damaga',
    url: 'http://damaga377vyvydeqeuigxvl6g5sbmipoxb5nne6gpj3sisbnslbhvrqd.onion',
    note: 'Hidden service — open via Tor Browser',
    variant: 'void',
  },
  {
    label: 'Darko',
    url: 'http://darkoxfbjibhbb65wtvdnjygyi46a4xrjcakqkrzuw7ch6o7xgxhxmid.onion/',
    note: 'Hidden service — open via Tor Browser',
    variant: 'darkroom',
  },
  {
    label: 'Deep Index',
    url: 'http://q3o3hdjbf6vwxdnpskyhxw7w7rnmnfhz2szbuala4q24x6csbp7adiad.onion/links',
    note: 'Hidden links directory — open via Tor Browser',
    variant: 'catalog',
  },
  {
    label: 'MEGA Drop',
    url: 'https://mega.nz/file/4z9nCIYL#LNH3WaJa36tkMcL6D6tPLt5EZ_WvNNpz8X3dEU9hQCk',
    note: 'MEGA single file — direct download',
    variant: 'cipher',
  },
  {
    label: 'Drive Locker',
    url: 'https://drive.google.com/drive/folders/1pt305LLTt83xbyyEFlZkLsSaxsSOlfBY',
    note: 'Google Drive folder — shared files',
    variant: 'relay',
  },
  {
    label: 'Drive Shelf',
    url: 'https://drive.google.com/drive/folders/1CgN7DE3pNRNh_4BA_zrrMLqWz6KquwuD',
    note: 'Google Drive folder — shared files',
    variant: 'shelf',
  },
  {
    label: 'elhacker.info',
    url: 'https://elhacker.info/',
    note: 'Classic Spanish hacker portal — tools, docs & community',
    variant: 'portal',
  },
  {
    label: 'Klskg',
    url: 'http://klskg4ypyrdfgkquqpwx53xjk5upkto3elmcakcvdxggyzpb4lxwl2qd.onion/',
    note: 'Hidden service — open via Tor Browser',
    variant: 'trapdoor',
  },
  {
    label: 'Jaat Forum',
    url: 'http://jaat7efxnopgxe7ypxzqpb46qmbaca36r7shexsowofexbfqp6p7xaad.onion/viewforum.php?f=47',
    note: 'Tor forum — open via Tor Browser',
    variant: 'forum',
  },
  {
    label: 'Swamws',
    url: 'http://swamws6z5ftw6cyfhtqdv36zv6h52vttutls4exxj77ltvtlch2wdcid.onion/',
    note: 'Hidden service — open via Tor Browser',
    variant: 'lantern',
  },
  {
    label: 'Orealm',
    url: 'http://orealmvxooetglfeguv2vp65a3rig2baq2ljc7jxxs4hsqsrcemkxcad.onion',
    note: 'Hidden service — open via Tor Browser',
    variant: 'zipper',
  },
  {
    label: 'Sploitony',
    url: 'https://sploitony.com/blog.html',
    note: 'anthonytuff - cybersecurity articles, tutorials & research',
    variant: 'chronicle',
  },
  {
    label: 'FreeXR / exploits',
    url: 'https://github.com/FreeXR/exploits',
    note: 'known Android / Quest exploits — CVEs, PoCs & root chains',
    variant: 'redacted',
  },
  {
    label: 'Google Security Research',
    url: 'https://github.com/google/security-research',
    note: 'Google security advisories + PoCs · kernelCTF, v8CTF & coordinated disclosure',
    variant: 'spotlight-google-security',
  },
  {
    label: 'Floor 796',
    url: 'https://floor796.com/',
    note: 'endless pixel-art animation - one office floor, never stops',
    variant: 'arcade',
  },
  {
    label: 'zhuowei / GitHub',
    url: 'https://github.com/zhuowei?tab=repositories',
    note: 'iOS / Android exploit PoCs — 394 repos, a new project every Thursday',
    variant: 'pick',
  },
  {
    label: 'Linux Kernel Exploitation',
    url: 'https://github.com/xairy/linux-kernel-exploitation',
    note: 'xairy — curated kernel exploitation techniques, exploits & write-ups · 6.7k★',
    variant: 'cred',
  },
  {
    label: 'Allele Security',
    url: 'https://allelesecurity.com/intro-linux-kernel-exploitation-part-1/',
    note: 'intro to kernel exploitation, part 1 — net/sched NULL-deref, GDB + QEMU',
    variant: 'gdb',
  },
  {
    label: 'CVE Exploits Archive',
    url: 'https://git.churchofmalware.org/K3ysTr0K3R/CVE-Exploits-Archive',
    note: 'K3ysTr0K3R — a collection of CVE-indexed PoC exploits · Python',
    variant: 'cve',
  },
  {
    label: 'AV EVASION LOADER',
    url: 'https://github.com/Jieyab89/Loader-and-shell-code-AV-Evasion',
    note: 'Jieyab89 — loader + shellcode AV evasion',
    variant: 'av',
  },
  {
    label: 'OFFENSIVE RUST',
    url: 'https://github.com/trickster0/OffensiveRust/tree/master',
    note: 'trickster0 — offensive Rust implants & tooling',
    variant: 'rust',
  },
  {
    label: 'RUSTRED OPS',
    url: 'https://github.com/joaoviictorti/RustRedOps/blob/main/Encryption_Shellcode/src/aes.rs',
    note: 'joaoviictorti — RustRedOps AES-encrypted shellcode',
    variant: 'aes',
  },
  {
    label: 'RUST SC LOADER',
    url: 'https://github.com/brosck/RustSCLoader/blob/main/src/main.rs',
    note: 'brosck — RustSCLoader (Rust + shellcode loader)',
    variant: 'sc',
  },
  {
    label: 'BOLUS',
    url: 'https://docs.rs/bolus/0.3.0/bolus/',
    note: 'docs.rs — Bolus 0.3.0 Rust syscall library',
    variant: 'bolus',
  },
  {
    label: 'AV DEFENSE ROOM',
    url: 'https://tryhackme.com/r/room/avevasionshellcode',
    note: 'TryHackMe — AV evasion room',
    variant: 'thm',
  },
  {
    label: 'OFFENSIVE NIM',
    url: 'https://github.com/byt3bl33d3r/OffensiveNim/blob/master/src/shellcode_bin.nim',
    note: 'byt3bl33d3r — OffensiveNim shellcode bin',
    variant: 'nim',
  },
  {
    label: 'RUSTIC64',
    url: 'https://github.com/safedv/Rustic64',
    note: 'safedv — Rustic64 loader',
    variant: 'rustic',
  },
  {
    label: 'DEF CON C#',
    url: 'https://github.com/mvelazc0/defcon27_csharp_workshop/blob/master/Labs/lab3/1.cs',
    note: 'mvelazc0 — DEF CON27 C# workshop lab',
    variant: 'defcon',
  },
  {
    label: 'NET INJECTION',
    url: 'https://www.ired.team/offensive-security/code-injection-process-injection/injecting-and-executing-.net-assemblies-to-unmanaged-process',
    note: 'iRed Team — .NET → unmanaged process injection',
    variant: 'net',
  },
  {
    label: 'FGSEC NET',
    url: 'https://fgsec.net/posts/Injecting-dotNet-Assemblies-To-Unmanaged-Processes/',
    note: 'fgsec — .NET assembly injection into unmanaged processes',
    variant: 'dotnet',
  },
  {
    label: 'PIC SHELLCODE',
    url: 'https://ppn.snovvcrash.rocks/red-team/maldev/pic-shellcode',
    note: 'ppn — maldev PIC shellcode',
    variant: 'pic',
  },
  {
    label: 'CLICKONCE',
    url: 'https://www.adroxz.foo/ab-using-clickonce-for-initial-access-and-persistence',
    note: 'adroxz — abusing ClickOnce for initial access and persistence',
    variant: 'clickonce',
  },
  {
    label: 'Corelan Research',
    url: 'https://www.corelan.be/',
    note: 'Exploit development · vulnerability research · Windows internals',
    variant: 'corelan',
  },
  {
    label: 'a13xp0p0v',
    url: 'https://a13xp0p0v.github.io/',
    note: 'Linux kernel exploitation',
    variant: 'a13xp0p0v',
  },
  {
    label: 'Maxwell Dulin',
    url: 'https://maxwelldulin.com/',
    note: 'Heap exploitation',
    variant: 'maxwell-dulin',
  },
  {
    label: 'Capt. Meelo',
    url: 'https://captmeelo.com/',
    note: 'Binary exploitation',
    variant: 'capt-meelo',
  },
  {
    label: 'Independent Malware',
    url: 'https://captmeelo.com/redteam/maldev/2022/10/17/independent-malware.html',
    note: 'Capt. Meelo — independent malware development',
    variant: 'capt-meelo',
  },
  {
    label: 'Diary of a reverse-engineer',
    url: 'https://doar-e.github.io/',
    note: 'Reverse engineering',
    variant: 'doar-e',
  },
  {
    label: 'Hex-Rays',
    url: 'https://hex-rays.com/blog/',
    note: 'IDA and binary analysis',
    variant: 'hex-rays',
  },
  {
    label: 'Secret Club',
    url: 'https://secret.club/',
    note: 'Low-level Windows research',
    variant: 'secret-club',
  },
  {
    label: '0x00sec',
    url: 'https://0x00sec.org/',
    note: 'Low-level security research and community',
    variant: 'zerozero-sec',
  },
  {
    label: 'wetw0rk',
    url: 'https://github.com/wetw0rk?tab=repositories',
    note: 'Milton Valencia · Windows exploitation research',
    variant: 'wetw0rk',
  },
  {
    label: 'Evasion',
    url: 'https://juliohenkes.github.io/evasion/',
    note: 'Júlio Henkes · dossier 01',
    logo: '/link-art/logos-finished/juliohenkes.github.io.svg',
    variant: 'evasion-dossier',
  },
  {
    label: 'Windows Shellcode Analysis',
    url: 'https://blog.yunolay.com/windows-shellcode-analysis/',
    note: 'Yunolay · analysis and detection',
    logo: '/link-art/logos-finished/blog.yunolay.com.png',
    variant: 'shellcode-analysis',
  },
  {
    label: 'SNK-RAT',
    url: 'https://github.com/uzokingkong/SNK-RAT',
    note: 'Snaky C2 — Rust + Nim EDR evasion: indirect syscalls, KCT injection, LSB steganography',
    variant: 'serpent',
  },
  {
    label: 'Deep Hacking',
    url: 'https://blog.deephacking.tech/es/',
    note: 'Blog de ciberseguridad en español — 133 artículos, 0days incluidos',
    variant: 'abyss',
  },
  {
    label: 'S12 Cybersecurity',
    url: 'https://github.com/S12cybersecurity?tab=repositories',
    note: '109 repos — BYOVD, PPL reaping, ETW blinding & kernel-grade Windows research',
    variant: 's12',
  },
  {
    label: 'CyberAP',
    url: 'https://github.com/CyberAP?tab=repositories',
    note: 'Stanislav Lashmanov — 64 repos of frontend craft, Vue internals & UI principles',
    variant: 'cyberap',
  },
  {
    label: 'WhisperLoader',
    url: 'https://github.com/Maldev-Academy/WhisperLoader',
    note: 'Maldev Academy — Thread Name-Calling + TP_DIRECT hijack, 0 target writes across 3 processes',
    variant: 'whisper',
  },
  {
    label: 'NoTrack AI',
    url: 'https://notrack.ai/chat',
    note: 'Uncensored AI chat — no cookies, no logs, no tracking',
    variant: 'notrack',
  },
  {
    label: 'LIRA DOCS-TECH',
    url: 'https://lira.epac.to/DOCS-TECH/',
    note: 'Huge Italian docs mirror — AI, hacking, programming, manuals & retro archives',
    variant: 'lira-mirror',
  },
  {
    label: 'N17Pro3426',
    url: 'https://github.com/N17Pro3426?tab=repositories',
    note: 'DogeTech · 294 repos — GDI malware, ransomware, trojans & source dumps',
    variant: 'n17-vault',
  },
  {
    label: 'PoC Index',
    url: 'https://pocindex.io/?sev=CRITICAL',
    note: '179k CVEs indexed — 88k with public PoCs, filter by severity & KEV',
    variant: 'poc-index',
  },
  {
    label: 'Executioner0x00',
    url: 'https://github.com/Executioner0x00?tab=repositories',
    note: 'Katie2024gt · 81 repos — GDI malware, trojans & source-code collections',
    variant: 'executioner',
  },
  {
    label: 'Kittysploit',
    url: 'https://github.com/SIA-IOTechnology/Kittysploit-framework/tree/b4eb88ed70b653505fbacdfb71e6f587ded751f7/modules/exploits/windows',
    note: 'Kittysploit Framework · Windows modules',
    logo: '/link-art/logos-finished/github.com.png',
    variant: 'kittysploit',
  },
  {
    label: 'Notepad++ · CVE-2026-48778',
    url: 'https://github.com/Unclecheng-li/poc-lab/tree/a7b3459f93ae837c5784f92be02c690ed5ce7c70/Desktop%20%26%20Client%20Apps/CVE-2026-48778%20Notepad%2B%2B%20RCE',
    note: 'Notepad++ · RCE proof of concept',
    logo: '/link-art/logos-finished/github.com.png',
    variant: 'notepad-cve',
  },
  {
    label: 'Tradecraft Garden',
    url: 'https://tradecraftgarden.org/docs.html',
    note: 'Crystal Palace · documentation',
    variant: 'tradecraft-garden',
  },
  {
    label: 'klezVirus',
    url: 'https://github.com/klezVirus?tab=repositories',
    note: 'Windows internals · security research and tooling',
    logo: '/link-art/logos-finished/github.com.png',
    variant: 'research-profile',
  },
  {
    label: 'Trickest CVE',
    url: 'https://github.com/trickest/cve',
    note: 'Year-indexed CVE records with public PoC references · regularly updated',
    variant: 'spotlight-trickest-cve',
  },
  {
    label: 'PoC Index / GitHub',
    url: 'https://github.com/0xMarcio/pocindex',
    note: 'Public CVE PoC search across GitHub, Nuclei, ExploitDB, Metasploit & Vulhub',
    variant: 'spotlight-pocindex-repo',
  },
  {
    label: 'PoC in GitHub',
    url: 'https://github.com/nomi-sec/PoC-in-GitHub',
    note: 'Auto-collected GitHub PoCs · year-indexed from 1999 through 2026',
    variant: 'spotlight-poc-github',
  },
  {
    label: 'Sploitus',
    url: 'https://sploitus.com/',
    note: 'Exploit and hacktool search engine',
    logo: '/link-art/spotlight/sploitus.png',
    variant: 'spotlight-sploitus',
  },
  {
    label: 'michalbednarski',
    url: 'https://github.com/michalbednarski?tab=repositories',
    note: 'GitHub repositories and projects',
    logo: '/link-art/spotlight/michalbednarski.png',
    variant: 'spotlight-michal',
  },
  {
    label: 'Android’s Install Flow',
    url: 'https://konata.github.io/posts/android-application-installation/',
    note: 'AOSP PackageInstaller · PIA and session installs',
    logo: '/link-art/spotlight/konata.png',
    variant: 'spotlight-konata',
  },
  {
    label: 'RATandroid',
    url: 'https://github.com/ZafranYusof/RATandroid',
    note: 'Android remote access trojan research project',
    logo: '/link-art/spotlight/zafranyusof.png',
    variant: 'spotlight-ratandroid',
  },
  {
    label: 'CyberMeowfia',
    url: 'https://github.com/NebuSec/CyberMeowfia/',
    note: 'VEGA CVE research · proof-of-concept collection',
    logo: '/link-art/spotlight/nebusec.png',
    variant: 'spotlight-cybermeowfia',
  },
]
