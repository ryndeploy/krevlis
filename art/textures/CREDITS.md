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

The case board's cork has no Poly Haven match and keeps its generated texture.

## Generated
- `src/assets/station/*.jpg`, `art/blender/props/tex/cooler_body.jpg`: drawn with OpenAI's image model for KREVLIS.
