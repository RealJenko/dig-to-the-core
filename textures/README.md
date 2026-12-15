# Surface textures for the new look

`looktex.js` holds the photo textures the new look (the default; off with `#look=old`) uses, packed as base64 JPEGs (`window.LOOKTEX`) because WebGL cannot read image files from a `file://` page. It is not loaded with `#look=old` (3.3 MB).

## Source and licence
All from [ambientCG](https://ambientcg.com), CC0 (public domain, no credit needed), the 1K-JPG downloads:
Grass004, Ground048, Rock030, Rock035, Planks021, Bricks059, Plaster003, RoofingTiles006.
Only the colour, normal (OpenGL) and roughness maps were kept.

## How they were made
- `grass_*` (Grass004), `dirt_*` (Ground048), `rock_*` (Rock030, shallow layers), `rockdeep_*` (Rock035, layer 5 down): colour 1024/512 px, normal 512 px, roughness 256 px.
- `surf_*`: a 3 x 2 atlas of 512 px cells: Planks021 (wood), Bricks059, Plaster003 / RoofingTiles006, Rock030 (stone), Ground048. The colour atlas is divided by each picture's average colour and set to mid-grey, so it adds pattern but not colour.
- Shrunk and assembled in Blender (`--background`, Python), saved as JPEG, then base64-encoded into `looktex.js`.

Used by `look.js` (see `docs/design.md`, "Stylised realistic look").
