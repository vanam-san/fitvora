---
title: Install Fitvora
description: Download Fitvora for Android, Windows or Linux, install it and keep it up to date.
---

All files are on the [latest release](https://github.com/vanam-san/fitvora/releases/latest). To check a download,
compare its SHA-256 checksum with the one in `SHA256SUMS.txt` on the same page.

## Android

Fitvora runs on phones and tablets with **Android 7.0 or later** and a 64-bit ARM processor (`arm64-v8a`).

1. On your phone, open the [latest release](https://github.com/vanam-san/fitvora/releases/latest).
2. Download the file that ends in `_arm64-v8a.apk`. The `.aab` file is for app stores and cannot be
   installed directly.
3. Open the downloaded file. If Android asks, allow your browser or file manager to install apps.

## Windows

Fitvora runs on **Windows 10 and 11** with a 64-bit Intel or AMD processor.

1. Download the file that ends in `_x64-setup.exe` and open it.
2. The installer is not signed, so Windows may show “Windows protected your PC”. If the file came from the
   release page above, choose **More info**, then **Run anyway**.
3. Follow the installer. It needs no administrator rights. If Microsoft's WebView2 is missing, the installer
   downloads it.

## Linux

Fitvora runs on 64-bit Intel and AMD computers with a system as new as **Ubuntu 24.04** or **Debian 13**.

| System | File | Install |
|---|---|---|
| Ubuntu, Debian, Mint | `_amd64.deb` | `sudo apt install ./Fitvora_*_amd64.deb` |
| Fedora | `_x86_64.rpm` | `sudo dnf install ./Fitvora_*_x86_64.rpm` |
| Others | `_amd64.AppImage` | Make it executable with `chmod +x`, then open it |

## Update the app

Fitvora does not use the internet, so it cannot tell you about a new version. Look at the
[releases page](https://github.com/vanam-san/fitvora/releases) from time to time, and install the new
file over the old one. Your data stays. On Windows, choose **Do not uninstall** if the installer asks.

:::caution
Uninstalling Fitvora on Android deletes your data. On Windows the uninstaller deletes it if you tick **Delete the
application data**. [Make a backup](/fitvora/data/backup/) first.
:::

Next: [first start](/fitvora/start/first-start/), or [Fitvora on a computer](/fitvora/start/computer/).
