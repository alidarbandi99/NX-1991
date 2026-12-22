"""Restore pinned development-only tools for tests/builds; never imported by the product."""

from __future__ import annotations

import argparse
import hashlib
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = "7e3474aeb4b6850111851c73d89582620d5b3f92"
DOCUMENT_REVISION = "af969f20494f6c6f3c58e61fd6b5f9514f31fb60"
DOCUMENT_FILES = {
    ".github/release-notes/v0.6.8.md": "f10448d1fc965a7d4739ab45da4a1fe6fc48752e",
    "AGRINEST-MASTER-ARCHITECTURE-FA.md": "43b967e44d75c61ee62b0b3cc0f7efff5851737a",
    "CONTRIBUTING.md": "f319cfcd0f6f9b073a1634e18f12baafe0fea413",
    "RELEASE.md": "371eddf33db5c3d41278d2f1365deef02d79c8e9",
    "docs/api.md": "917e04c96430777929f77fb76fc0257ab18ebdce",
    "docs/architecture.md": "d4da56b07f3c5a95543d5f8cd2801ca89c7e87d1",
    "docs/cli.md": "04d2ce80bf454124ed2bec4affaa2d73a5d7b880",
    "docs/data-formats.md": "9d1ce44dabe564246aac0a732998bfdce98a725b",
    "docs/ec.md": "43ee0c8136bda786e52e621a4bb937ca159a9470",
    "docs/solver.md": "7b92fea791699292f899390b805e1364396d42c7",
    "docs/usage.md": "bec2881502455093bd2597b02212804b3f3181e5",
    "frontend/app/atlas/MASTER-ARCHITECTURE-FA.md": "2c4c6e04ac1b7714bb61903f6a00b568c9e8cbf1",
    "frontend/app/climate/MASTER-ARCHITECTURE-FA.md": "1256b85df4a934ca0768dd8e67e01c25501b049e",
    "frontend/app/dashboard/MASTER-ARCHITECTURE-FA.md": "7291dc05418ae5825b903bec4c85a4e41fcf675a",
    "frontend/app/industrial/MASTER-ARCHITECTURE-FA.md": "69ca8bacd5febf4e5d7c78a6b3a1eb0bffca9427",
    "frontend/app/nutrition/MASTER-ARCHITECTURE-FA.md": "987ab388e8232bd85e4c68d54cdbd4d1d1ca2ce8",
    "frontend/app/settings/MASTER-ARCHITECTURE-FA.md": "33eb0bd334eb6e43358d3ef79ecbf524854a711b",
    "frontend/app/soil/MASTER-ARCHITECTURE-FA.md": "1237811d8919f1100bbce335e57e6c32af5585a5",
    "frontend/app/tissue/MASTER-ARCHITECTURE-FA.md": "984380eedaf67622fc6e525398b59f6b8f961066",
    "frontend/app/water/MASTER-ARCHITECTURE-FA.md": "dbb4b5867201c334a51465ffafd11095067d5afd",
    "tests/fixtures/npktools_reference/README.md": "74d9b4dc4e6501075b61041d3143d8f7581bef34",
}
RETIRED_DOCUMENTS = {
    "docs/NUTRITION-MASTER-ARCHITECTURE-FA.md": "3602ef64fca14198ae5d9ee1f1b9a12975c1b436",
    "docs/architecture-map-fa.svg": "aee137740c17b434443e2d4081977c8b62432ca9",
    "frontend/app/MASTER-ARCHITECTURE-FA.md": "e47b848e392ecc5fdddca5028a3353d61b30c2b2",
}
FILES = {
    "scripts/acid_capacity_smoke_helpers.cjs": "f2ca413e8fc9b8492527a2d59bc06783bc5ae2e1",
    "scripts/acid_feedback_smoke.cjs": "3648cc9a2281bd657a78c5910317068dfce30e48",
    "scripts/architecture-manager/README-FA.md": "c3275be3c68ebae921fd07f97b1e95c761bf7c3c",
    "scripts/architecture-manager/README.md": "9e644d05413c0148533c66aeab45f1217263892a",
    "scripts/architecture-manager/manager.py": "ea5ae350d938474b0cd8cbc9974bf535fb5504a2",
    "scripts/architecture-manager/ownership.json": "2878e6eb75c351fac97982920200b7caa3a42a83",
    "scripts/architecture-manager/parse_frontend.cjs": "439bbcbde3646aac9c46bb123a2f8e259289b8b8",
    "scripts/architecture-manager/repair_tokens.cjs": "777b427861a5af9afd3f5e4161fe6d4761f9b01e",
    "scripts/architecture-manager/run_auto.py": "ff1bc0b6483817b3a79c5a2d7759d109219bcc3e",
    "scripts/architecture-manager/selftest.py": "b2969adf7557c7dc1fa87b0353535d41cd9759cc",
    "scripts/atlas_gesture_smoke.cjs": "f57773b11dcc494068ba4ec3a26c73af87c5acee",
    "scripts/audit_nutrition_architecture.py": "d3afc813316af7463c4adca894895396e72c9aa7",
    "scripts/ble_smoke.cjs": "093d01e4707bf4802f67a54eb45019acd91b2b56",
    "scripts/browser_catalogue_migration_smoke.cjs": "b2ee1e94ea014592aad7f527a0639795962c7fcd",
    "scripts/build_offline_web.py": "0011b2b2074b153319af437a33288fe0178c6506",
    "scripts/c10_signed_fixture.json": "9f3539f629cc55a93114e380c8dad8016b79e390",
    "scripts/check_release_version.py": "8978e74af587e866d758c2b5ee11a5a425b44970",
    "scripts/climate_detail_smoke.cjs": "5d33ad1580341a9fa5b501b897c97aa62f4dddb8",
    "scripts/climate_translation_reviews.json": "d80c5b1ad67fcefbeadb8e6f7917c9036585cea7",
    "scripts/explicit_mixing_smoke.cjs": "e3d2e1b173300febd53e75267c513f2ef0153672",
    "scripts/frontend_smoke.cjs": "e88d6d1d20ff3ad46dbcf709bbc3d601491b48a9",
    "scripts/greenhouse_catalogue_smoke.cjs": "bd880b3a197c5027f3dbf99f287b4f76b66aa829",
    "scripts/history_list_smoke.cjs": "04d402a53edb6ca63b948b541ac6853be3edb790",
    "scripts/home_actions_smoke.cjs": "9882c88309f996d82545be32f6dcfb8354e69f4c",
    "scripts/industrial_palette_smoke.cjs": "012102b12bc56df924827c167b16429787c5325d",
    "scripts/land_browser.mjs": "dbc03cd36893caa9533d47dc087711b1ff8c57c7",
    "scripts/land_farmer_live.mjs": "7742a7d92699793e8540eac01d0a35fa5a1fa540",
    "scripts/land_live.mjs": "8926df36165f85d6318d1c2f270de6c30080f0d0",
    "scripts/manual_acid_smoke.cjs": "906e4037b5092d516b1aedaa386eb8234ad4c5e5",
    "scripts/module_surfaces_smoke.cjs": "6d38665ea960d12ce4963e25c46019929eb36771",
    "scripts/nutrition_detail_smoke.cjs": "ae76765f18faecca215677985fcda3d7a25788aa",
    "scripts/nutrition_direct_smoke.cjs": "de3b1f636fa15b96bcd5897b9ee2f71a101d9695",
    "scripts/nutrition_farmer_journeys.cjs": "0de96cd1f6efe6994a462e0b667e9026eb36dcb3",
    "scripts/nutrition_manual_e2e_smoke.cjs": "f994f7be27e76c201991461c557fd6b5a28272c0",
    "scripts/nutrition_preparation_smoke.cjs": "58db048508b90154399823123e209ec28c410454",
    "scripts/nutrition_source_reviews.json": "93d58c40aecb0c151c60f6e164d284eab9d17a6a",
    "scripts/p0_local_runtime_probe.py": "c8396e2e1f3ca910d5b8cf204c424cc88fad59c7",
    "scripts/p0_mobile/AgrinestNavigationUITests.swift": "4e0a802effb7ad9a68481e569ea9c0a6b242b55f",
    "scripts/p0_mobile/CancelledEdgeGesture.java": "8ce171b21f26ee9554a67b1e28345b86f562666d",
    "scripts/p0_mobile/P0NetworkProbe.java": "c4cdf0e6d4a0f3bce343a6194df014903b88bd83",
    "scripts/p0_mobile/android-smoke.sh": "6a0139fb7296d61eb6ff6226a1b61eb7f4314060",
    "scripts/p0_mobile/build-android.sh": "073a10db2e568f13c17cfe26733e714566e0acbb",
    "scripts/p0_mobile/central-mirror.sh": "8db8b4e83beda7c15079124b0be7cf40e70b0296",
    "scripts/p0_mobile/export-ios-signed.sh": "9f58d25ff2dccce5e17ca10f28df3d67e45d4786",
    "scripts/p0_mobile/inject-smoke.sh": "547bc28f096ecf0b6f01481d608b69f3bca85cf0",
    "scripts/p0_mobile/install-ios-device.sh": "ab2d9b923caba5dcf3bad87477ee5142c188c566",
    "scripts/p0_mobile/ios-edge-project.rb": "2deeb32d294dfb6a30af2cc1e6f103928255141f",
    "scripts/p0_mobile/ios-edge-test.sh": "5e6408d86f29e34b12144349afae746c209d9b3c",
    "scripts/p0_mobile/ios-smoke.sh": "6313eaa17670e906fda060cce18f0de57bb25ed2",
    "scripts/p0_mobile/package.json": "4b21cad1e2a1898c957b1d55b26a064e49aab6f2",
    "scripts/p0_mobile/prepare.sh": "f144f3a057791bd7b9fa6ab5cab2cab8f609d6bc",
    "scripts/p0_native_app.js": "e1c1817fa68645e94249cb0d3b2f88beed1dcaff",
    "scripts/p0_stock_parity.mjs": "57df6d6964ae9503955cd24c3f750b279d7694d6",
    "scripts/p0_ui_scenario.js": "848407c49954cdb1d5149b941760621970c0298e",
    "scripts/p0_wasm_browser.cjs": "bcad1facd097a2a37964c0b5d105f6ad41e29ed4",
    "scripts/p0_wasm_engine_probe.py": "19cbd7a0334015d5da48d49f160ac3b0644fc214",
    "scripts/p0_web_app.cjs": "ef90a5d0ed0cbac3e6bca571f1392908b9f8209f",
    "scripts/p0_windows_gui.py": "b54100cb9a185f4229eb1a0283cd602d4ee758b6",
    "scripts/p0_windows_ui.js": "902361835a92a90bd3485168fc0428054bea6115",
    "scripts/packaging/README.txt": "ca487973045770ed66b1e087ad7c79585b4c2bd8",
    "scripts/packaging/build_linux.sh": "7d59218228d6ad35a38b4bbea02508ef436301b3",
    "scripts/packaging/build_windows.ps1": "5b742d88460d60e57bd9ed7af4668270bddaf1fc",
    "scripts/packaging/build_windows_installer.ps1": "e59366915f44b4946eaedf477e7a8d923265f386",
    "scripts/packaging/horticalc.iss": "abf37b602fd1bece4f16078f94e5a4d0c8e4e343",
    "scripts/packaging/horticalc.spec": "3a22cf767366e00fb2d5440d5d6280ff8d5935ba",
    "scripts/packaging/smoke_linux_gui.py": "b3b210b2648d2b2caf96bb814a322aef27ef8b0c",
    "scripts/packaging/smoke_windows_installer.ps1": "96a7db924117f4aeca7cb252c95dc523d2aa6981",
    "scripts/packaging/verify_linux_bundle.py": "4a10ec8d97cf0c22ffa917930ab0afa7bc643ebd",
    "scripts/packaging/write_windows_version_info.py": "3265487157548330dc0a4d81b1281ae2c0dd1639",
    "scripts/prepare_lab_fixture.py": "4709f082df15280ff59cbdae0bb76de022079ed1",
    "scripts/science_workspace_smoke.cjs": "21de5429a054628c4d505e30e1426b864bdc5855",
    "scripts/scientific_dark_smoke.cjs": "ab6d05762695b0c66f56e32a37b5e87e078ef8c0",
    "scripts/settings_smoke.cjs": "d9b099dd33663d5b0effd953dfdd3a427b925dd6",
    "scripts/soil_detail_smoke.cjs": "a2a542efbdd9a782f0549846d8a533b2f097df61",
    "scripts/state_smoke.cjs": "3df6b6d37db075bcb7f6358553da401ec56c1e8e",
    "scripts/step07_lab_smoke.cjs": "e2e748adb75ea17727339cd77fe98d04030c0075",
    "scripts/stock_copy_smoke.cjs": "f2ac5dcafe72aba6652e4b11ac2ea487ab5f39fc",
    "scripts/stock_measurement_smoke.cjs": "f05633bd9b609444a0e4d01d2d7faea07dbd62ad",
    "scripts/stock_smoke.cjs": "609ce83b4ebf6e357ae845e1b55629b1a57315e0",
    "scripts/stock_volume_smoke.cjs": "d3907057dc0aec4f0ee28aad03b78aebc3327cde",
    "scripts/stock_wired_smoke.cjs": "2be6348b7250998e1ba99a5fbef553f1842138ac",
    "scripts/theme_palette.cjs": "db74e3fb33c4db1f3305a9c43aba526333004a2a",
    "scripts/tissue_workspace_smoke.cjs": "af8129607f7fc9f58c1c7e4fea955b97a2438075",
    "scripts/ui-coverage-audit/README.md": "1e75a47e563ef6fe50896b5448f4102ac2b9a488",
    "scripts/ui-coverage-audit/audit.py": "a500859a686d69385cdbf6563128fa34c6b28147",
    "scripts/ui-coverage-audit/merge_browser_evidence.py": "e171cfc61aa89dd9a46002a641f2711deb542d15",
    "scripts/ui-coverage-audit/observe-browser.cjs": "95892b300e1d5afba71cdcf38e20ffbe30ff9ab3",
    "scripts/virtual_wired_smoke.cjs": "7606271526ce905da2201652261d48ae22420bba",
    "scripts/water_alkalinity_smoke.cjs": "8a988946da89d86869de658ae7250aa727088017",
    "scripts/water_lab_smoke.cjs": "720c24d63aeaa78ca2366187e8b59f9840bcbabc",
    "scripts/workspace_smoke.cjs": "1df13174dd140f95de2423913b7f92f0fd685540",
}
PREVIOUS = {
    "scripts/packaging/horticalc.spec": "ca5787521353207306757445f598bbbffad77b24",
    "scripts/build_offline_web.py": "41472f16404cd13f5cfd2c070f2f05bd027ffc0d",
    "scripts/p0_mobile/prepare.sh": "8f76629aebc1d20e036178aaa69b604c6dc584ee",
    "scripts/architecture-manager/ownership.json": "0129d4ab043db748633d2bd14627081da3b2296e",
}
EXECUTABLES = {
    "scripts/p0_mobile/ios-edge-test.sh",
    "scripts/packaging/build_linux.sh",
}


def blob_id(data: bytes) -> str:
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data, usedforsecurity=False).hexdigest()


def git(*args: str, root: Path = ROOT) -> bytes:
    return subprocess.check_output(["git", "-C", str(root), *args])


MIGRATED = {
    "scripts/packaging/horticalc.spec": "e8f34686b820d6ab055d4c8ec9d08225332f293e",
    "scripts/audit_nutrition_architecture.py": "f310fee6b8f9cb5ad8ad90d870553215aa97d95e",
    "scripts/browser_catalogue_migration_smoke.cjs": "ab098e54a6377b078d195aa158666c32b313295c",
    "scripts/climate_detail_smoke.cjs": "e4d4bada65e10d245583e596c852f85c9b39237e",
    "scripts/frontend_smoke.cjs": "ad160f2a1251871af153da2b861de11bd645d133",
    "scripts/greenhouse_catalogue_smoke.cjs": "63f86543ffe3e611c770b3354c67414284c3fd96",
    "scripts/manual_acid_smoke.cjs": "c432a9a3e3c514007b048e0eacba3719cbcaedf9",
    "scripts/module_surfaces_smoke.cjs": "7e0991132c284d3642a0e5ee82bdc1a999e18a5d",
    "scripts/nutrition_detail_smoke.cjs": "56375d5fe78a22ec14b352fca24fc3e366f1d484",
    "scripts/nutrition_farmer_journeys.cjs": "9ca3d73682dcc75f7aaef8fbfca758ea928ad519",
    "scripts/nutrition_manual_e2e_smoke.cjs": "7696650c17b8bb07f7816895cdd2c5a2bdee4221",
    "scripts/science_workspace_smoke.cjs": "92029e79e2ff3db38945b8be77dbee22536d3c9e",
    "scripts/scientific_dark_smoke.cjs": "5a781d7827e92fa3f9ecef6fdcd0f3603b720c7f",
    "scripts/soil_detail_smoke.cjs": "07df4255e5b5c5de2bda7e041323d84a3e5dbb37",
    "scripts/state_smoke.cjs": "6ac7195b21440936ad23095967820e99f203c9de",
    "scripts/step07_lab_smoke.cjs": "7f53493f65619087aacc77506208479393f2252b",
    "scripts/tissue_workspace_smoke.cjs": "653cb1730215044a6a1a7a7ec96d056735a61962",
    "scripts/water_alkalinity_smoke.cjs": "6d0926d807d24724739cf6427dfbf6a982eec6bd"
}


def restore(source: Path | None = None) -> None:
    missing = []
    for name, digest in FILES.items():
        path = ROOT / name
        if not path.exists():
            missing.append(name)
            continue
        if path.is_symlink() or not path.is_file():
            raise RuntimeError(f"Unsafe development tool path: {name}")
        actual = blob_id(path.read_bytes())
        if actual in (digest, MIGRATED.get(name)):
            continue
        if actual == PREVIOUS.get(name) or (name == "scripts/p0_mobile/prepare.sh" and actual == "8a1fe16b21f62b7786313b71c6a0eafcf9ab100e") or (
            name == "scripts/architecture-manager/ownership.json"
            and actual in {"e3881d7f5814c758472a8c52a91550b644a30bf4", "e5f9762620487a537f84c16fff06330de81c166e", "065c0fdff2f3b36e07feac50474dec4dc7f1693d"}
        ):
            missing.append(name)
            continue
        raise RuntimeError(f"Local tool differs from pinned revision: {name}; back up or remove it first")

    if missing and source is None:
        try:
            git("cat-file", "-e", REVISION + "^{commit}")
        except (OSError, subprocess.CalledProcessError):
            try:
                git("fetch", "--no-tags", "--depth=1", "origin", REVISION)
            except (OSError, subprocess.CalledProcessError) as exc:
                raise RuntimeError(
                    "Development tools are separate from the product. Download the pinned development-tools "
                    "revision and run python scripts/restore_audit_tools.py --source <extracted-directory>."
                ) from exc
    payloads = {}
    for name in missing:
        if source is None:
            data = git("show", f"{REVISION}:{name}")
        elif (source / ".git").exists():
            # Read exact Git blobs, even when Windows checkout converts newlines.
            data = git("show", f"{REVISION}:{name}", root=source)
        else:
            data = (source / name).read_bytes()
        if blob_id(data) != FILES[name]:
            raise RuntimeError(f"Development tool checksum mismatch: {name}")
        payloads[name] = data
    for name, data in payloads.items():
        path = ROOT / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    patch = ROOT / "reports/tests/archived-suite/V33-tool-migrations.patch"
    # Git checkout may translate the archived text patch to CRLF on Windows.
    # Pinned tool blobs are restored byte-for-byte, so apply a canonical LF patch.
    patch_bytes = patch.read_bytes().replace(b"\r\n", b"\n")
    for name, expected in MIGRATED.items():
        path = ROOT / name
        if blob_id(path.read_bytes()) == expected:
            continue
        subprocess.run(["git", "-c", "core.autocrlf=false", "apply", "--include=" + name, "-"], cwd=ROOT,
                       input=patch_bytes, check=True)
        if blob_id(path.read_bytes()) != expected:
            raise RuntimeError(f"Migration checksum mismatch: {name}")
    if os.name != "nt":
        for name in EXECUTABLES:
            path = ROOT / name
            path.chmod(path.stat().st_mode | 0o111)


def restore_documents() -> None:
    """Read pinned documentation for engineering checks only, never runtime."""
    checkout = ROOT / ".reports-checkout"
    destination = checkout / "reports"
    for name, digest in RETIRED_DOCUMENTS.items():
        retired = destination / name
        if retired.is_file() and not retired.is_symlink() and blob_id(retired.read_bytes()) == digest:
            retired.unlink()
    missing = []
    for name, digest in DOCUMENT_FILES.items():
        path = destination / name
        if path.is_file() and not path.is_symlink() and blob_id(path.read_bytes()) == digest:
            continue
        missing.append(name)
    if not missing:
        return
    source = checkout if (checkout / ".git").exists() else ROOT
    try:
        git("cat-file", "-e", DOCUMENT_REVISION + "^{commit}", root=source)
    except (OSError, subprocess.CalledProcessError):
        git("fetch", "--no-tags", "--depth=1", "origin", DOCUMENT_REVISION, root=source)
    for name in missing:
        data = git("show", f"{DOCUMENT_REVISION}:reports/{name}", root=source)
        if blob_id(data) != DOCUMENT_FILES[name]:
            raise RuntimeError(f"Documentation checksum mismatch: {name}")
        path = destination / name
        if path.is_symlink():
            raise RuntimeError(f"Unsafe documentation path: {name}")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--documents", action="store_true")
    args = parser.parse_args()
    restore(args.source)
    if args.documents:
        restore_documents()


if __name__ == "__main__":
    main()

