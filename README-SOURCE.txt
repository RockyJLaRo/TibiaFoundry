Tibia Foundry 9.1 - complete source code
==============================================

TibiaFoundry-9.1-Source.zip holds everything needed to open, build, test, package and continue developing
Tibia Foundry 9.1. Build outputs (bin, obj, dist), editor state and release folders are left out.

Project structure
-----------------
  src/TibiaFoundry.slnx            the solution (open this)
  src/TibiaFoundry.App/            the WPF program (.NET 10, MVVM): Views, ViewModels, Services, Assets
  src/TibiaFoundry.Core/           the engine: client formats, sprites, appearances, Asset Library (SQLite),
                                   content workflows, processing queue, exports
  src/TibiaFoundry.Tests/          xUnit v3 tests (some need a local Tibia client; they skip without one)
  src/Directory.Build.props        version (9.1, the only place to change it), shared build settings
  src/Directory.Packages.props     NuGet package versions (central package management)
  docs/                            user and developer documentation (06_Build_and_Setup.md, 11_Maintenance_Guide.md)
  tools/release/                   packaging: package_release.py, make_notices.py, build_installer.py,
                                   make_release_artifacts.py, assemble_release.py, installer/TibiaFoundry.wxs
  tools/benchmarks/                workload benchmarks of the 8.8.1 performance audit (results/ holds the numbers)
  TibiaFoundry-9.1-ReleaseNotes.md, TibiaFoundry-9.0-Audit.md, TibiaFoundry-9.0.5-Audit.md, TibiaFoundry-9.0.5-TestingReport.md, TibiaFoundry-9.0.5-ReleaseNotes.md, TibiaFoundry-9.0.3-ReleaseNotes.md, TibiaFoundry-9.0.2-ReleaseNotes.md, TibiaFoundry-9.0.1-ReleaseNotes.md, TibiaFoundry-9.0-ReleaseNotes.md, TibiaFoundry_Performance_Audit.md (8.8.1), older release notes
  website/                         tibiafoundry.com: src/ (template, CSS, JS, images), build_site.py, site/ (built)

Prerequisites
-------------
  * Windows 10/11 x64
  * .NET 10 SDK (https://dotnet.microsoft.com/download)
  * Optional: Visual Studio 2026 / Rider / VS Code with C# Dev Kit
  * Packaging: Python 3.11+; WiX Toolset 5.0.2 (dotnet tool install -g wix --version 5.0.2)
  * Website: Python 3 with Pillow (pip install pillow)

Open, restore, build, test (from src/)
--------------------------------------
  Open src/TibiaFoundry.slnx in Visual Studio, or use the command line:
    dotnet restore TibiaFoundry.slnx
    dotnet build TibiaFoundry.slnx
    dotnet test TibiaFoundry.slnx
    dotnet run --project TibiaFoundry.App

Distributions (from src/, then from the repository root)
--------------------------------------------------------
  Folder (non-portable) edition, used by the installer:
    dotnet publish TibiaFoundry.App/TibiaFoundry.App.csproj -c Release -r win-x64 --self-contained true -p:PublishReadyToRun=true -o ../dist/TibiaFoundry-9.1-win-x64
  Portable edition (one self-contained executable):
    dotnet publish TibiaFoundry.App/TibiaFoundry.App.csproj -p:PublishProfile=Portable
  Then, from the repository root:
    python -I tools/release/package_release.py          notices, edition ZIPs, source ZIP, checksums in dist/
    python -I tools/release/build_installer.py          dist/TibiaFoundry-9.1-win-x64.msi
    python -I website/build_site.py                      website/site/
    python -I tools/release/make_release_artifacts.py    Release_Artifacts/
    python -I tools/release/assemble_release.py          Release/9.1/ (TibiaFoundry-9.1-Installer.msi, -Portable.zip, -Source.zip, SHA256SUMS.txt)
    python -I tools/release/make_release_directory.py    Release/TibiaFoundry_Release_9.1/ (Application, Website, Checksums, Documentation: all five packages)

9.1 release in one go (from the repository root; uses the scripts above, writes Release/9.1/)
--------------------------------------------------------------------------------------------------
    python -I scripts/check_version.py --expect 9.1 --future 9.1.1 --ui   version checks incl. a rebuilt future version
    python -I scripts/build_release.py      -MSI.zip (with TibiaFoundry-9.1.msi), -Portable.zip, -Source.zip, -Website.zip, SHA256SUMS.txt
    python -I scripts/verify_release.py --smoke --rebuild   archive integrity, contents, MSI metadata, portable start, rebuilds
    python -I scripts/protected_paths.py verify <repo> <baseline.json>   games/, pokemon/, tools/, .github/, CNAME, robots.txt unchanged

Benchmarks (8.8.1; read the installed client only)
--------------------------------------------------
    dotnet run -c Release --project tools/benchmarks -- "%LOCALAPPDATA%\Tibia\packages\Tibia" %TEMP%\tf-bench [scenario...] [--reps N]
    add -p:TfSrc=<other source>\src to measure another version with the same harness; the scenario "dump" writes results to compare byte for byte

The program and its data
------------------------
  The installed edition keeps settings, logs and the Asset Library in %LOCALAPPDATA%\TibiaFoundry;
  the portable edition keeps them in TibiaFoundry-Data next to its executable.
