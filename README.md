# Tesla-style dashboard for Home Assistant

A set of Lovelace cards modelled on the interface of a modern Tesla: black canvas, large type, few borders, and controls you swipe, drag and hold. At its centre is a live 3D Model Y whose doors, windows, charge cable and lights follow the real car.

![3D car card](docs/images/tablet-car.png)

<sub>All screenshots use demo data.</sub>

## The car card

| Home | Controls | Climate |
|---|---|---|
| ![Home](docs/images/car-home.png) | ![Controls](docs/images/car-controls.png) | ![Climate](docs/images/car-climate.png) |

| Charging | Security |
|---|---|
| ![Charging](docs/images/car-charging.png) | ![Security](docs/images/car-security.png) |

`custom:tesla-3d-card` works with the official [Tesla Fleet](https://www.home-assistant.io/integrations/tesla_fleet/) integration.

- Drag to turn the car. The camera moves to suit each topic.
- Battery, range, odometer, cabin temperature and charging progress.
- Lock, climate, seat and wheel heaters, trunk, windows, charge port, charge limit, Sentry Mode, location and software.
- The frunk asks "Are you sure?" first, because it can only be closed by hand.
- `hologram: true` switches to a blue hologram skin for pop-ups:

![Hologram skin](docs/images/hologram.png)

## The rest of the house

![Cards](docs/images/cards.png)

| Card | Shows |
|---|---|
| `tesla-home-card` | Clock, weather, people, small facts |
| `tesla-rows-card` | Lights, switches and sensors as rows or tiles. Tap a tile to switch, drag sideways to dim, hold for details |
| `tesla-climate-card` | Thermostat |
| `tesla-tv-card` | What is on, app buttons and a swipe pad. Speaks Android TV, Fire TV, LG webOS and Roku |
| `tesla-media-card` | Music with a player picker |
| `tesla-appliance-card` | Oven, hood, dishwasher, fridge and robot vacuum, drawn from their live state |
| `tesla-alarm-card` | Alarm with a code pad |
| `tesla-calendar-card` | Month view and the day's events |
| `tesla-stats-card` | Ring gauges |
| `tesla-photo-card` | A picture, QR code or online/offline image |

## The wall tablet

`custom:tesla-wall-panel` is a full-screen panel for a wall tablet, with light faders, a thermostat ring, slide-to-unlock, media and scenes around a central stage that shows the house, the car or the cameras.

![Wall tablet](docs/images/tablet.png)

The house view uses the separate [NeonPlan 3D](https://neonplan.app/manual/) integration, which you need to install and set up yourself. Without it the stage stays empty, as in this screenshot, and everything else works.

## Install

1. Copy the contents of `dist/` to `/config/www/tesla/`.
2. Copy `themes/tesla.yaml` to `/config/themes/` and make sure `configuration.yaml` has:

   ```yaml
   frontend:
     themes: !include_dir_merge_named themes
   ```

3. In **Settings → Dashboards → ⋮ → Resources**, add these as JavaScript modules. The last two are only for the wall tablet.

   ```text
   /local/tesla/tesla-3d-card.js?v=1
   /local/tesla/tesla-ui.js?v=1
   /local/tesla/jarvis-wall-panel.js?v=1
   /local/tesla/tesla-wall-panel.js?v=1
   ```

4. Reload themes, choose **Tesla** in your profile, and add the cards. After an update, raise the `?v=` numbers so browsers fetch the new files.

## Configure

The car card finds everything from the prefix of your entity IDs. If your battery sensor is `sensor.my_tesla_battery_level`, the prefix is `my_tesla`:

```yaml
type: custom:tesla-3d-card
prefix: my_tesla
name: Model Y
color: silver   # silver, white, black, grey, blue, red or "#rrggbb"
```

It expects the integration's default entity names after the prefix (`_battery_level`, `_charge_limit`, `_climate`, `_frunk` and so on). Anything missing is hidden or shown as unknown.

More examples: [`examples/dashboard.yaml`](examples/dashboard.yaml) and [`examples/wall-panel.yaml`](examples/wall-panel.yaml).

## Build

```bash
npm install
npm run build
```

The sources are in `src/`. `src/build-model.mjs` turns the original GLB into the small version in `dist/`, with one node for each moving part.

## Credits

- Car model: ["Tesla Model Y 2025"](https://sketchfab.com/3d-models/tesla-model-y-2025-a66f7673a09d4fcb84d37111433f05a9) by [joyemeng](https://sketchfab.com/joyemeng), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and modified. Changes are listed in [`dist/MODEL-LICENSE.txt`](dist/MODEL-LICENSE.txt); keep that file with the model.
- 3D rendering: [three.js](https://threejs.org/) (MIT).

An independent project, not affiliated with or endorsed by Tesla. The cards send real commands to your car and home, so try them while you can see the car.
