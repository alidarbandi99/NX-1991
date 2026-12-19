# V13 startup checkpoint

Baseline: AGRINEST-local-V12.zip; SHA256 84c1ead5c6410f33cc23d34c515ef4b1fc1625e5d2559c7794d43b8bb52d9c2f; live HEAD not verified.

Owner: Shell / public presentation.

Changed files:
- frontend/app/shell.html
- frontend/app/science_modules.js
- frontend/app/main.js
- frontend/index.html
- frontend/styles/mobile-shell.css

Parallel home catalog and markup, manifest preload, bounded logo-only preview (1200 ms after JS init), preserve valid manifest on home preview failure, timing markers, stylesheet completion guard. No scientific changes.

Checks: Node syntax 2/2 passed; Android timing, browser regression, physical removal, live reports branch synchronization and APK build not executed. IMPLEMENTED — NOT YET VERIFIED.
