# Property walkthrough

One widget for any listing page or app. A visitor circles the house, flies from room to room, opens pins with facts, switches between day and twilight, follows a small floor plan, and shares the exact view. Each property is one JSON file and a folder of pictures.

## Put it on a listing page

1. Upload `walkthrough.js`, `embed.html` and your `homes` folder to a server with HTTPS.
2. Paste this where the photo gallery is:

```html
<script src="https://your-site.com/walkthrough/walkthrough.js" defer></script>
<property-walkthrough config="https://your-site.com/homes/villa/property.json" lang="ka"></property-walkthrough>
```

It fills the width it is given and keeps a 16:9 shape (4:5 on phones). For another shape, set `aspect-ratio` or `height` on the tag in your CSS. Nothing 3D loads until someone presses start. If the pictures are on a different domain from the page, that server must send the header `Access-Control-Allow-Origin: *`. If your site sets a Content-Security-Policy, it must allow the script's address and `blob:` images.

**A button that opens it over the page**, with the same script tag:

```html
<button data-walkthrough="https://your-site.com/homes/villa/property.json">3D walkthrough</button>
```

**An iframe**, for sites that do not allow scripts. The same address works in a web view inside an iPhone or Android app:

```html
<iframe src="https://your-site.com/walkthrough/embed.html?config=/homes/villa/property.json&lang=ka"
  style="width:100%;aspect-ratio:16/9;border:0" allowfullscreen
  allow="fullscreen; xr-spatial-tracking; accelerometer; gyroscope; magnetometer; clipboard-write; web-share"></iframe>
```

To see the demo on your computer, run `npx serve` in this folder and open the address it prints. Opening `index.html` by double-click does not work, because browsers block 3D files read from disk.

## Swap in a new property

Copy a folder in `homes`, replace the pictures and edit `property.json`. Nothing in the code changes.

- **`homes/apartment`** is the one to copy for most listings. It needs one 360° photo per room and a floor plan picture. Any 360° camera makes the photos.
- **`homes/villa`** is the full version: exterior orbit, flights through the building, and two kinds of light. It also needs a 3D model of the building and pictures rendered in a circle around it (the villa has 24). An architect's 3D project has both, so this suits new developments best.

| Your material | What visitors get |
|---|---|
| One 360° photo per room | Rooms, door markers, pins, floor plan, VR, sharing. Moving between rooms is a step and a cross-fade. |
| A second photo per room in the evening | The day and twilight button |
| A 3D model of the building (`geometry`) and camera positions | Continuous flights through doors and up stairs |
| Exterior renders in a circle (`exterior.views`) as well | The photorealistic exterior orbit |
| Only a textured 3D model of the outside (`exterior.model`) | An exterior orbit lit live, less realistic than renders |

Buttons for features a property does not have are left out by themselves. The widget works in current versions of Chrome, Edge, Safari and Firefox, and needs WebGL 2.

### The JSON

```json
{
  "id": "vake-12",
  "property": {
    "title": { "en": "Apartment in Vake", "ka": "ბინა ვაკეში" },
    "price": "$145,000",
    "cta": { "label": "Book a viewing", "href": "https://your-site.com/book/12" }
  },
  "start": "living",
  "floors": [{ "id": "main", "name": "Apartment", "plan": "plan.svg" }],
  "scenes": [
    {
      "id": "living",
      "name": { "en": "Living room", "ka": "მისაღები" },
      "size": "28 m²",
      "floor": "main",
      "plan": { "x": 0.36, "y": 0.75 },
      "view": { "yaw": 16, "pitch": -7 },
      "panorama": "rooms/living.jpg",
      "links": [{ "to": "kitchen", "yaw": 100, "pitch": -30 }],
      "hotspots": [{ "yaw": -145, "pitch": -5, "title": "South windows", "text": "Floor to ceiling.", "facts": [["Width", "4.2 m"]] }]
    },
    { "id": "kitchen", "name": "Kitchen", "floor": "main", "plan": { "x": 0.66, "y": 0.58 }, "panorama": "rooms/kitchen.jpg", "links": [{ "to": "living", "yaw": -121, "pitch": -45 }] }
  ]
}
```

- Any text can be plain, or one text per language. English and Georgian buttons are built in. Add or change button texts under `labels`, for example `"labels": { "ka": { "start": "დაიწყე" } }`.
- File addresses are read from where the JSON is.
- `yaw` is the direction in degrees, clockwise. 0 is the top of the floor plan. `pitch` is up or down, with down negative. If the middle of a photo does not face the top of the plan, put the direction it does face in `heading`. To find a yaw and pitch, turn the walkthrough to the spot and press share: the link ends with `walk-living-<yaw>-<pitch + 90>-<light>`.
- `plan` places the room on the floor plan: `x` from left to right and `y` from top to bottom, both from 0 to 1.
- `panorama` is a 2:1 picture, 4096 to 8192 pixels wide. JPG works, and WebP is about a third smaller. `preview` is an optional small copy (about 1400 wide) that shows first.
- For day and twilight, add `"moods": ["day", "twilight"]` and write `{mood}` in picture names: `"rooms/living-{mood}.jpg"`.
- `area: "exterior"` on a scene (a terrace, a balcony) puts it under the Exterior button.
- `theme` sets `accent`, `onAccent` (text on the accent colour) and `font`.

With a 3D model, places are positions in metres instead of angles: `[x, y, z]` with y up, in the model's own coordinates.

- `geometry`: a GLB of the building with its furniture as plain shapes, without colours. Leave the window glass out. Files made smaller with `gltfpack -cc` work. If your host refuses `.glb` files, save it as a JSON file with the text `{ "glb": "<the file in base64>" }`.
- `position` on a scene: where that 360° picture was taken. Link by id only (`"links": ["kitchen"]`). `via` lists points the camera passes on the way, for corners and stairs. A point can also have its own 360° picture, `{ "position": [x, y, z], "panorama": "rooms/stairs-{mood}.webp" }`, which keeps a long or winding way sharp. The villa has two on its stairs.
- `bounds` on a floor: `[left x, top z, right x, bottom z]` of the plan picture, so that rooms place themselves on it.
- `exterior`: pictures taken in a circle around `target`, 24 for a smooth turn and 12 at the least, at `radius` metres and `elevation` degrees. Picture 0 is taken from the south (+z), and the rest follow clockwise seen from above. `hfov` is the horizontal angle of the camera. `entry` is the scene the camera flies to first. `backdrop` is one 360° picture of the surroundings with the house hidden, which fills gaps behind the house.

## Settings on the tag

| Attribute | Does |
|---|---|
| `lang` | Language of the buttons and texts. Without it, the page's language is used |
| `scene`, `mood` | Open somewhere else than the JSON says |
| `autostart` | Load at once, without the cover |
| `poster` | Another cover picture |
| `plain-cover` | Leave the title off the cover |
| `stay-inline` | On phones, do not fill the screen after start |
| `share-url` | The page that shared links lead to |

Colours can also come from your CSS: `--walkthrough-accent`, `--walkthrough-on-accent`, `--walkthrough-font` and `--walkthrough-radius`.

## For developers

```js
const w = document.querySelector('property-walkthrough');
w.config = { ... };              // an object in place of a JSON address
w.start(); w.goTo('kitchen'); w.goTo('exterior'); w.setMood('day'); w.reset();
PropertyWalkthrough.open('/homes/villa/property.json', { scene: 'kitchen' });
w.addEventListener('walkthrough-scene', e => console.log(e.detail.scene));
```

Events: `walkthrough-start`, `-scene`, `-hotspot`, `-mood`, `-share`, `-cta`, `-close` and `-error`. From an iframe or web view they arrive as messages with `source: "property-walkthrough"`.

The source is in `src`. `config.js` reads the JSON, `engine.js` is the Three.js part and `walkthrough.js` is the interface with Tailwind classes. `npm install && npm run build` writes `walkthrough.js` again. The page that uses the widget needs neither Tailwind nor Three.js, and its styles do not leak in or out.
