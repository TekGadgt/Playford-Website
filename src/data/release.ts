// The desktop editor's current release on GitHub. Update the version, the files and
// their sizes (in bytes, from the release page) when a new one is published.
export const APP_VERSION = "0.2.0";

const BASE = `https://github.com/TekGadgt/Playford/releases/download/v${APP_VERSION}/`;

export const RELEASE_URL = `https://github.com/TekGadgt/Playford/releases/tag/v${APP_VERSION}`;
export const ALL_RELEASES_URL = "https://github.com/TekGadgt/Playford/releases";

export interface Download {
  system: string;
  /** Which machines it runs on. */
  runsOn: string;
  file: string;
  bytes: number;
  /** What to do with it, and how to get past the first-run warning. `Backticks` mark code. */
  steps: string;
}

export const DOWNLOADS: Download[] = [
  {
    system: "macOS",
    runsOn: "Apple silicon and Intel",
    file: `Playford-${APP_VERSION}-macos-universal.dmg`,
    bytes: 70_871_802,
    steps:
      "Open the disk image and drag Playford to Applications. It isn't notarized, so the first time, Control-click it and choose Open, or try to open it and then choose Open Anyway in System Settings, Privacy & Security.",
  },
  {
    system: "Windows",
    runsOn: "x86_64",
    file: `Playford-${APP_VERSION}-windows-x86_64.zip`,
    bytes: 49_958_754,
    steps:
      "Unzip it and run `Playford.exe`. It isn't signed, so SmartScreen may warn you: choose More info, then Run anyway.",
  },
  {
    system: "Linux",
    runsOn: "x86_64, glibc 2.39 or later, such as Ubuntu 24.04",
    file: `playford-${APP_VERSION}-linux-x86_64.tar.gz`,
    bytes: 54_620_513,
    steps:
      "Unpack it and run `./install.sh`, which installs to `~/.local`. It needs ALSA and D-Bus (`libasound2` and `libdbus-1-3`).",
  },
];

export const downloadUrl = (d: Download) => BASE + d.file;

/** The size in megabytes, rounded, as file managers show it. */
export const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;
