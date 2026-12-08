"""Create and verify deterministic, unbound Make application release archives."""

import argparse
from datetime import datetime
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent.parent
MODULE_IDS = ["createScrapingTask", "getScrapingResults", "getScrapingTask", "makeApiCall", "runSerpQuery"]
DOCUMENTS = ["docs/SETUP.md", "docs/API-CONTRACT.md", "docs/TESTING.md", "docs/RELEASE.md", "docs/IMPLEMENTATION-STATUS.md", "docs/DYNAMIC-SCRAPERS.md", "docs/PRODUCTION-PACKAGE.md", "docs/evidence/native-runtime.md", "docs/evidence/dynamic-scrapers-2026-11-21.md", "blueprints/README.md"]


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def sha256(value):
    return hashlib.sha256(value).hexdigest()


def safe_name(name):
    path = PurePosixPath(name)
    return bool(name) and "\\" not in name and ":" not in name and not path.is_absolute() and all(part not in ("", ".", "..") for part in name.split("/"))


def zip_timestamp(timestamp):
    value = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    if value.year < 1980 or value.year > 2107:
        raise ValueError("Release timestamp is outside the ZIP range")
    return (value.year, value.month, value.day, value.hour, value.minute, value.second // 2 * 2)


def write_archive(path, entries, timestamp):
    with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for name in sorted(entries):
            if not safe_name(name):
                raise ValueError("Unsafe archive entry")
            info = ZipInfo(name, zip_timestamp(timestamp))
            info.compress_type = ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, entries[name], compress_type=ZIP_DEFLATED, compresslevel=9)


def verify_archive(path, expected, timestamp):
    with ZipFile(path) as archive:
        names = archive.namelist()
        if names != sorted(expected) or len(names) != len(set(names)):
            raise ValueError("Unexpected, duplicate, or missing archive entries")
        for info in archive.infolist():
            if not safe_name(info.filename) or info.date_time != zip_timestamp(timestamp):
                raise ValueError("Invalid archive path or timestamp")
            if info.external_attr >> 16 != 0o100644 or info.compress_type != ZIP_DEFLATED:
                raise ValueError("Invalid archive file mode or compression")
            if archive.read(info) != expected[info.filename]:
                raise ValueError("Archive content checksum mismatch")
        if archive.testzip() is not None:
            raise ValueError("Archive CRC validation failed")


def read_tree(directory):
    files = {}
    if not directory.is_dir():
        raise ValueError("Required release directory is missing")
    for path in sorted(directory.rglob("*")):
        if path.is_symlink():
            raise ValueError("Release symlinks are not permitted")
        if path.is_file():
            files[path.relative_to(directory).as_posix()] = path.read_bytes()
    return files


def release_name(environment, version):
    if environment not in ("test", "production") or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid release identity")
    return "thordata-make-" + environment + "-" + version


def source_provenance():
    # Git is invoked directly so packaging works on any machine with Git on
    # PATH, without a local command wrapper.
    def git(*arguments):
        return subprocess.check_output(["git", *arguments], cwd=ROOT, text=True, encoding="utf-8").strip()
    commit = git("rev-parse", "HEAD")
    if not re.fullmatch(r"[0-9a-f]{40,64}", commit):
        raise ValueError("Cannot establish source commit")
    status = git("status", "--porcelain=v1", "--untracked-files=all", "--", ".")
    return {"commit": commit, "dirty": bool(status), "scope": "acen-sdk-package/make", "statusSha256": sha256(status.encode("utf-8"))}


def referenced_app_files(app):
    manifest = json.loads(app["makecomapp.json"])
    if manifest.get("origins") != []:
        raise ValueError("Private deployment origins must not be packaged")
    if manifest.get("components", {}).get("function") != {}:
        raise ValueError("Custom-function components are not permitted in the native-only release")
    if any(re.search(r"\btd[A-Z][A-Za-z0-9_]*\s*\(", content.decode("utf-8")) for content in app.values()):
        raise ValueError("Custom-function calls are not permitted in the native-only release")
    expected = {"makecomapp.json"}
    expected.update(path for path in manifest["generalCodeFiles"].values() if path)
    for components in manifest["components"].values():
        for component in components.values():
            expected.update(path for path in component["codeFiles"].values() if path)
    if expected != set(app) or not all(safe_name(path) for path in expected):
        raise ValueError("App contains unexpected or missing files")
    return manifest


def payload(environment, release):
    app = read_tree(ROOT / "build" / environment / "app")
    referenced_app_files(app)
    profile = json.loads((ROOT / "config" / (environment + ".json")).read_text("utf-8"))
    entries = {"app/" + name: data for name, data in app.items()}
    readme = "# " + profile["label"] + " - Make Application Package\n\n"
    readme += "Environment: " + environment + ". Package version: " + release["version"] + ".\n\n"
    readme += "Fixed API origin: `" + profile["apiOrigin"] + "`. Fixed scraper origin: `" + profile["scraperOrigin"] + "`.\n\n"
    readme += "This ZIP contains an unbound Make Apps Editor project. It is not a one-click scenario import. Pair the extracted app with a separate private Make app for this environment. Keep account credentials and origin bindings outside this release.\n\n"
    readme += "Attach `icon.svg` (or `icon.png` when the editor requires a bitmap) as the app icon. The icon is account metadata and does not travel with the deployed code; without it the module picker shows a broken image placeholder.\n\n"
    readme += "This release uses native Make IML and contains no custom functions. Platform validation is pending: native expression behavior, credential compatibility, and cloud endpoint reachability have not been established by local checks. No exported and validated scenario blueprints are included. Follow the recovery recipes in blueprints/README.md.\n\n"
    if environment == "test":
        readme += "The historical test endpoints use HTTP. Confirm cloud reachability before running scenarios.\n\n"
    else:
        readme += "Production SDK catalog deployment and validation are pending. Synchronizing this package does not deploy the production API. The production app never uses test discovery endpoints.\n\n"
    readme += (ROOT / "README.md").read_text("utf-8")
    entries["README.md"] = readme.encode("utf-8")
    entries["CHANGELOG.md"] = (ROOT / "CHANGELOG.md").read_bytes()
    for name in ("icon.svg", "icon.png"):
        icon = ROOT / "assets" / name
        if not icon.is_file():
            raise ValueError("Required application icon is missing: " + name)
        entries[name] = icon.read_bytes()
    for name in DOCUMENTS:
        path = ROOT / name
        if path.is_file():
            entries[name] = path.read_bytes()
        elif name == "blueprints/README.md":
            raise ValueError("Required recovery recipe documentation is missing")
    return entries


def make_manifest(environment, release, entries, provenance):
    lock = json.loads((ROOT / "schemas/schema-lock.json").read_text("utf-8"))
    profile = json.loads((ROOT / "config" / (environment + ".json")).read_text("utf-8"))
    return {
        "formatVersion": 1,
        "environment": environment,
        "version": release["version"],
        "archiveTimestamp": release["archiveTimestamp"],
        "source": provenance,
        "platformValidation": "pending",
        "remoteAppBound": False,
        "blueprints": {"included": False, "validated": False, "reason": "No validated Make scenario exports are available; setup documentation describes recovery recipes."},
        "recipes": {"included": "blueprints/README.md" in entries, "files": ["blueprints/README.md"] if "blueprints/README.md" in entries else [], "importable": False},
        "modules": MODULE_IDS,
        "engines": lock["engines"],
        "scraperCatalog": {
            "mode": "runtime",
            "endpoint": profile["apiOrigin"] + profile["sdkOperationsPath"],
            "productTypes": ["text"],
            "executionPaths": ["/builder"],
            "noFallback": True,
        },
        "schemaHashes": {entry["path"]: entry["sha256"] for entry in lock["files"]},
        "files": {name: sha256(data) for name, data in sorted(entries.items())},
    }


def selected_environments(environment=None):
    if environment is None:
        return ("test", "production")
    if environment not in ("test", "production"):
        raise ValueError("Invalid release environment")
    return (environment,)


def read_checksums(dist, required=True):
    path = dist / "SHA256SUMS"
    if not path.exists() and not required:
        return {}
    checksums = {}
    for line in path.read_text("utf-8").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  (thordata-make-(?:test|production)-[0-9]+\.[0-9]+\.[0-9]+\.zip)", line)
        if not match or match[2] in checksums:
            raise ValueError("Invalid or duplicate archive SHA256SUMS entry")
        archive = dist / match[2]
        if archive.is_symlink() or not archive.is_file() or sha256(archive.read_bytes()) != match[1]:
            raise ValueError("Archive SHA256SUMS mismatch")
        checksums[match[2]] = match[1]
    return checksums


def package_all(environment=None):
    environments = selected_environments(environment)
    release = json.loads((ROOT / "config/release.json").read_text("utf-8"))
    dist = (ROOT / "dist").resolve()
    dist.mkdir(exist_ok=True)
    provenance = source_provenance()
    checksums = read_checksums(dist, required=False)
    for selected in environments:
        name = release_name(selected, release["version"])
        target = (dist / name).resolve()
        if target.parent != dist or target.name != name or target.is_symlink():
            raise ValueError("Unsafe release output path")
        entries = payload(selected, release)
        entries["release-manifest.json"] = json_bytes(make_manifest(selected, release, entries, provenance))
        if target.exists():
            shutil.rmtree(target)
        target.mkdir()
        for relative, data in sorted(entries.items()):
            destination = target / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(data)
        archive = dist / (name + ".zip")
        if archive.is_symlink():
            raise ValueError("Unsafe release archive path")
        write_archive(archive, entries, release["archiveTimestamp"])
        verify_archive(archive, entries, release["archiveTimestamp"])
        checksums[archive.name] = sha256(archive.read_bytes())
    (dist / "SHA256SUMS").write_text("".join(checksum + "  " + name + "\n" for name, checksum in sorted(checksums.items())), encoding="utf-8", newline="\n")
    verify_all(environment)


def verify_all(environment=None):
    environments = selected_environments(environment)
    release = json.loads((ROOT / "config/release.json").read_text("utf-8"))
    dist = ROOT / "dist"
    checksums = read_checksums(dist)
    for selected in environments:
        name = release_name(selected, release["version"])
        entries = read_tree(dist / name)
        if "release-manifest.json" not in entries:
            raise ValueError("Missing release manifest")
        manifest = json.loads(entries["release-manifest.json"])
        expected_payload = payload(selected, release)
        expected_manifest = make_manifest(selected, release, expected_payload, manifest.get("source"))
        source = manifest.get("source", {})
        if not isinstance(source, dict) or not re.fullmatch(r"[0-9a-f]{40,64}", source.get("commit", "")) or not isinstance(source.get("dirty"), bool):
            raise ValueError("Invalid source provenance")
        if manifest != expected_manifest:
            raise ValueError("Release manifest scope, profile, validation status, or checksum mismatch")
        expected_payload["release-manifest.json"] = json_bytes(expected_manifest)
        if entries != expected_payload:
            raise ValueError("Extracted release contains unexpected or modified entries")
        archive = dist / (name + ".zip")
        verify_archive(archive, entries, release["archiveTimestamp"])
        if checksums.get(archive.name) != sha256(archive.read_bytes()):
            raise ValueError("Archive SHA256SUMS mismatch")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--environment", choices=("test", "production"))
    options = parser.parse_args()
    if options.verify:
        verify_all(options.environment)
        print((options.environment.title() if options.environment else "Both") + " release archives and extracted trees passed integrity checks.")
    else:
        package_all(options.environment)
        print("Created " + (options.environment if options.environment else "both") + " deterministic release archives and SHA256SUMS.")
