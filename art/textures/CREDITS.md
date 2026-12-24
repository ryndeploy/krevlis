# Texture credits

## Poly Haven (CC0, https://polyhaven.com/license)
Downloaded 2026-12-21 at 1k (JPG): colour, OpenGL normal and roughness maps, in `art/textures/polyhaven/`.
The prop scripts (`art/blender/props/station_props.py`, `PH` table) rescale each map to the material's own
colour and roughness and pack them into the GLBs in `public/assets/models/`.

| Asset | Used for (material → props) |
|---|---|
| [wood_table_001](https://polyhaven.com/a/wood_table_001) | desk_top, table_top, desk_counter, stmt_top, board_frame → Homicide desks, briefing table, front desk top, statement-room table, case board frame |
| [blue_metal_plate](https://polyhaven.com/a/blue_metal_plate) | desk_steel, phone_case → desk bodies and drawers, payphone case (brought to grey) |
| [metal_plate_02](https://polyhaven.com/a/metal_plate_02) | chair_chrome, desk_chrome, board_alu, seat_steel, table_steel, stmt_leg, rack_wire → chair bases, desk trim, whiteboard frame, seat beams, table legs, leaflet rack |
| [fabric_pattern_07](https://polyhaven.com/a/fabric_pattern_07) (col_1) | chair_mesh → office chair seat and back |
| [weathered_pvc_tank](https://polyhaven.com/a/weathered_pvc_tank) | seat_shell → waiting-room plastic seats |

The guard booth's props (`art/blender/props/sawmill_booth.py`) use wood_table_001, blue_metal_plate, metal_plate_02 and
weathered_pvc_tank too; its monitor pictures are shots of the game itself.

The case board's cork has no Poly Haven match and keeps its generated texture.

## Generated
- `src/assets/station/*.jpg`, `art/blender/props/tex/cooler_body.jpg`: drawn with OpenAI's image model for KREVLIS.

### Gravehill Sawmill (downloaded 2026-12-24 at 1k, colour maps only, saved as WebP in `src/assets/sawmill/`)
| Asset | Used for |
|---|---|
| [rusty_corrugated_iron](https://polyhaven.com/a/rusty_corrugated_iron) | iron.webp → the mill hall's walls and sliding door |
| [concrete_block_wall](https://polyhaven.com/a/concrete_block_wall) | block.webp → the break building's walls |
| [distressed_painted_planks](https://polyhaven.com/a/distressed_painted_planks) | planks.webp → the guard booth's walls |
| [snow_02](https://polyhaven.com/a/snow_02) | snow.webp → the ground |
| [snow_03](https://polyhaven.com/a/snow_03) | trampled.webp → where trucks and people go |
| [asphalt_snow](https://polyhaven.com/a/asphalt_snow) | asphalt.webp → the road |
| [pine_bark](https://polyhaven.com/a/pine_bark) | bark.webp → the log piles; the bottom quarter of fir.webp → the firs' trunks (the boughs in it are modelled and rendered by art/blender/props/fir_trees.py) |
| [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001) | floor.webp → the break building's floor |
| [ceiling_interior](https://polyhaven.com/a/ceiling_interior) | ceiling.webp → its ceiling |
| [long_white_tiles](https://polyhaven.com/a/long_white_tiles) | tiles.webp → its toilet's walls |

The break building's props (`art/blender/props/sawmill_break.py`) use wood_table_001, blue_metal_plate, metal_plate_02
and weathered_pvc_tank; its posters, paper and labels are our own drawing (`art/blender/props/sawmill_break_atlas.py`).

The front desk's props (`art/blender/props/front_desk_items.py`) use blue_metal_plate and metal_plate_02; their labels, forms, notices and posters are our own drawing (`art/blender/props/front_desk_atlas.py`).
