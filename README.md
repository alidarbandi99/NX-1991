# Agrinest NutriLab

## معرفی مخزن

سورس اصلی AGRINEST NutriLab؛ آزمایشگاه تغذیه، آب، خاک، بافت گیاهی، اقلیم، صنعت و اطلس زمین، همراه با داشبورد و تنظیمات. کدهای Python، API، رابط کاربری و داده‌های علمی در این مخزن قرار دارند. وضعیت پذیرش و آزمون‌ها تابع مستندات پروژه است.


[Mandatory contributor instructions](AGENTS.md). [Single current master roadmap and audit](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/AGRINEST-MASTER-ARCHITECTURE-FA.md).

Agrinest NutriLab is an offline-first, open-source horticultural laboratory and nutrient solution application. It includes nutrition, soil and plant tissue interpretation, greenhouse climate, land assessment and equipment review. It turns fertilizer analyses, water data, batch volume,
doses, and RO mixing into elemental, oxide, NPK, dissolved-ion, ion-balance, and
EC results. The Solver works backwards from a nutrient target or published
formula to calculate doses from the fertilizers you actually have, making it
useful for reproducing or adapting solutions with alternative agricultural
products.

The greenhouse climate laboratory includes local VPD, light, engineering, ventilation, thermal-screen and sensor-data calculations. Optional cloud review requires explicitly configured server credentials and user consent; it does not replace the local scientific engine. Current capabilities and acceptance gaps are recorded only in the master roadmap.

## Quick start

### Windows installer (recommended)

1. If a verified release exists, download `horticalc-vX.Y.Z-windows-setup.exe` from the
   [latest release](https://github.com/hydrobuddyor2-maker/Ali/releases/latest).
2. Run the installer and choose the destination and shortcuts. It installs for
   the current user without administrator rights.
3. Start **Agrinest NutriLab** from the selected Start Menu or desktop shortcut.

### Portable Windows

1. Download `horticalc-vX.Y.Z-windows.zip` from the latest release.
2. Before extracting, right-click the ZIP and open **Properties**. If Windows
   shows **Unblock** under **Security**, select it and click **Apply**.
3. Then extract the complete archive to a writable directory and run
   `Horticalc.exe` inside it. See [startup problems](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/usage.md#startup-problems)
   if it was extracted before unblocking.

### Linux

1. Download `horticalc-vX.Y.Z-linux.tar.gz` for x86_64 from the latest release.
2. Extract it to a writable directory.
3. Run `./horticalc` from the extracted directory.

To run from source, see [Contributing](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/CONTRIBUTING.md).

## First calculation

1. Open **Calculator** and set the batch volume.
2. Add a fertilizer and enter its dose.
3. Select or enter the water analysis.
4. Choose **Calculate** and inspect the nutrient and EC results.

The **Solver** performs the reverse workflow: provide nutrient targets and the
fertilizers it may use, then review the proposed doses before applying them.

## System requirements and startup help

Windows 10 and 11 require the
[Microsoft WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/),
which is already present on most current systems. If Agrinest NutriLab reports it
missing, install it from Microsoft.

The Linux build requires GTK 3 and WebKitGTK 4.1:

```bash
# Ubuntu, Debian, and Linux Mint
sudo apt update && sudo apt install -y libgirepository-1.0-1 gir1.2-webkit2-4.1

# Fedora
sudo dnf install -y webkit2gtk4.1
```

If a portable Windows copy reports Mark of the Web, Windows' downloaded-file
security metadata, delete the freshly extracted application, unblock the
original ZIP if the option appears, and extract it again. Agrinest NutriLab stores
startup details in `logs/launcher.log`.

## Documentation

- [Using Agrinest NutriLab](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/usage.md)
- [Command-line interface](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/cli.md)
- [HTTP API](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/api.md)
- [Solver and EC models](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/solver.md) · [EC](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/ec.md)
- [Data formats](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/data-formats.md)
- [Architecture](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/architecture.md)
- [Contributing](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/CONTRIBUTING.md) · [Releases](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/RELEASE.md) · [Security](SECURITY.md)

## Data and safety

Bundled fertilizer data and target profiles are point-in-time references, not
manufacturer instructions. Check current labels and technical documentation
before mixing or dosing a real solution.

## License

Agrinest NutriLab is licensed under GPL-3.0-or-later. See [LICENSE](LICENSE).
