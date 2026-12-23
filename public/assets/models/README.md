Blender에서 내보낸 .glb 파일을 두는 곳. 목록은 src/chapters/ch01/assets.ts, 이름 규칙은 src/game/assets.ts 참고.

여러 모델이 같이 쓰는 그림은 tex/ 에 한 번만 둔다. Blender에서 모델을 새로 내보낸 뒤에는 `python tools/pack_models.py` 를 한 번 돌린다(그림을 WebP로 줄이고, 같은 그림은 tex/ 의 파일 하나를 같이 쓰게 바꾼다).
