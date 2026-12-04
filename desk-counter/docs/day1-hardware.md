# Day 1: confirm the hardware works

Goal: prove each piece of hardware works on its own, using known-good example
code, before any of your own code runs on it. If your app misbehaves later,
you will know it is not the board.

## Board facts (from Waveshare's docs)

| What | Value |
|---|---|
| Chip | ESP32-P4NRW32X, 32 MB PSRAM in the package, 32 MB NOR flash |
| Flashing port | The USB-C marked **USB TO UART** (the other USB-C is USB OTG) |
| Buttons | POWER (short press on, hold 2 s off), BOOT, RESET |
| Audio | ES8311 codec + NS4150B amplifier. I2S: MCLK GPIO13, SCLK GPIO12, ASDOUT GPIO11, LRCK GPIO10, DSDIN GPIO9. **Amplifier enable: GPIO53, active high.** |
| Speaker | GH 1.25 2-pin locking connector, 8 Ω 2 W |
| I2C | SCL GPIO8, SDA GPIO7 (external pull-ups fitted) |
| Wi-Fi | ESP32-C6 over SDIO, 2.4 GHz only. Components: `espressif/esp_wifi_remote==0.14.*`, `espressif/esp_hosted==1.4.*` |
| Examples | github.com/waveshareteam/ESP32-P4-WIFI6-Touch-LCD-5: `02_HelloWorld`, `04_wifistation`, `06_I2SCodec`, `07_Displaycolorbar`, `08_lvgl_demo_v9` and more |
| Case design | Mechanical drawings in the same repository, `hardware/mechanical` |

Work in this order. Each step depends on the one before it.

1. **Power it on as shipped.** If the factory demo shows up and responds to
   touch, the panel, backlight and touch controller are alive. Flashing anything
   overwrites the demo. Waveshare usually publishes the factory image so you can
   restore it.

2. **Read the boot log.** Flash `hello_world` through the USB-C port Waveshare's
   docs name for flashing, then open the monitor:

   ```bash
   idf.py -p PORT flash monitor
   ```

   Write down the chip revision, flash size and PSRAM size it reports. ESP32-P4
   silicon comes in v1.x and v3.x revisions, and they need matching ESP-IDF
   settings. ESP-IDF v5.5.6 builds for **v3.x by default** (the hello_world
   build on Dec 4 used `bootloader.rev3.ld`). If the log shows a v1.x chip, or
   the board refuses to boot with a revision error, run `idf.py menuconfig`,
   press `/`, search for "revision", select the option for revisions below 3.0,
   save, and build again.

   The test build already exists: `C:\esp-projects\hello_world`. In the IDF
   PowerShell: `cd C:\esp-projects\hello_world`, then
   `idf.py -p COMx flash monitor` (COMx = the port the board appears as in
   Device Manager). Ctrl+] leaves the monitor.

3. **Display and touch: Waveshare's LVGL example.** Check that touch lands where
   your finger is, colours are right, and there is no tearing or flicker.

4. **Audio: Waveshare's `06_I2SCodec` example.** Silence is almost always one of
   three things: the amplifier enable pin (GPIO53) not driven high, volume at 0
   (set it in menuconfig under Example), or the speaker not seated in its
   connector.

5. **Wi-Fi: the station example through the ESP32-C6.** The P4 has no radio.
   Wi-Fi goes over SDIO to the C6, which runs Espressif's esp-hosted firmware
   (`esp_wifi_remote` + `esp_hosted` components on the P4 side). If you see
   transport or "hosted" errors, the usual cause is a version mismatch between
   the host component and the firmware on the C6. Use the component versions
   the Waveshare example pins before trying to reflash the C6.

6. **HTTPS: one GET to a real HTTPS URL** with `esp_http_client` and the
   certificate bundle (`.crt_bundle_attach = esp_crt_bundle_attach`). This is the
   last unknown between the board and your server.

Done when all six pass. Keep each working example; they are your reference when
something breaks later.

Keep Waveshare's partition table and `sdkconfig.defaults` when you start your
own project. LVGL, a big font and a WAV file do not fit the default 1 MB app
partition.
