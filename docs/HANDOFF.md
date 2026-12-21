# KREVLIS 작업 인수인계 (2026-12-11)

클라우드 세션에서 하던 작업을, 사용자 컴퓨터(Blender 설치됨)에서 실행하는 새 세션으로 넘기기 위한 문서입니다.

## 0. 작업 규칙 (사용자 요청)

- 항상 한국어로 답변.
- 코드 수정 전에 단계별 계획을 먼저 보여주고, 사용자가 OK 한 뒤 시작.
- 파일 삭제는 반드시 먼저 확인.
- 스토리 고정: 기존 스토리를 임의로 바꾸지 말 것, 새 범인/피해자 추가 금지. 초반 단서가 Aaron을 범인으로 직접 지목하면 안 됨.
- 실제 모델 파일이 없으면 완성품처럼 보이는 대체 모델을 쓰지 말 것. 임시물은 placeholder로 분명히 표시.
- 기존 시스템(조사/증거/저장/UI)은 바꾸지 않고 연결만.
- 배포: `main` 브랜치 → GitHub Pages(krevlis.ryngame.com). 작업 후 `npm run build`로 확인.

## 1. 현재 상태

- 스택: Vite + TypeScript + three.js, 사운드는 Web Audio 합성, 저장은 IndexedDB. 개발자 표기: 은룡.
- 시작 페이드: 1초 유지 + 1초 페이드 (`src/main.ts` `START_HOLD_MS`, `START_FADE_MS`).
- 1장 시신: 코드로 만든 인체 모델은 "관절인형 같다"는 이유로 **되돌림**. 지금은 원래대로 시트를 덮은 형태(`P.sheetGeometry`/`P.sheetTex`)와 혈흔 평면(`P.poolTex`).
- 결정: 3D 모델은 사용자 컴퓨터의 **Blender로 만들어 GLB로 내보내고** 게임에서 GLTFLoader로 불러옴.

## 2. 남은 작업 (우선순위 순)

1. **GLB 로딩 구조** (사용자 OK 아직 안 받음 — 계획 먼저 제시)
   - 모델 위치: `public/assets/models/` (Vite public 폴더 신설)
   - 에셋 목록(manifest): id, 파일, 위치/회전/크기, placeholder 여부
   - GLTFLoader + DRACOLoader + MeshoptDecoder
   - 이름 규칙으로 자동 연결: `COL_*` → 충돌체, `INSPECT_<증거id>` → 조사 영역, `CAM_<증거id>` → 조사 카메라 위치
   - 로드 실패 시 화면/콘솔에 어떤 파일이 실패했는지 보고, 기존 시트 모델로 대체
2. **피해자 시신 GLB** + 시트 2종 + 혈흔 데칼
3. 아파트 307호 셸 → 가구 → 증거물 → 경찰 소품
4. **공간 사운드** (계획 승인됨, 미착수): 사이렌(거리/주파수 변화), 경찰 무전 잡음+음성, 복도 발소리, 멀리 경찰 대화, 비/바람(소리만), 기계 험. 현재 `src/systems/audio.ts`는 StereoPanner 기반 → PannerNode(HRTF) 3D로 확장.
5. (사용자 쪽) 원격 `claude/main` 브랜치는 나중에 삭제.

## 3. 게임 좌표 (1장, `src/chapters/ch01/scene.ts`)

- 게임은 Y-up. Blender(Z-up) 좌표 = (게임 x, −게임 z, 게임 y). glTF 내보내기 "+Y Up"이면 자동 변환됨.
- 복도: x −1.1…1.1, z −1…12.4. 307호: x −8.2…−1.1, z −3…7. 현관문: 복도 서쪽 벽 z 2.5–3.5.
- 거실 z 1…7 / 욕실 x −8.2…−6, z 1…3.6 / 침실 z −3…1.
- 소파 x −4.4…−2.2, z 6.2–6.93 / 커피테이블 x −3.8…−2.8, z 5.05–5.6 (휴대폰 (−3.15, 0.425, 5.3))
- 식탁 x −6.5…−5.5, z 4.95–5.75 / TV x −5.9, z 1.3–2.35 / 냉장고 x −8.13…−7.45, z 6.3–6.93
- 달력 (−1.215, 1.5, 1.75) / 벽 낙서 (−4.75, 1.62, 1.08)
- **시신**: 중심 (−3.1, 0, 3.15), rotation.y 0.08, 충돌 x −4.0…−2.15, z 2.78…3.5, 조사 포커스 (−2.35, 0.15, 3.15), fov 46. 혈흔 중심 (−2.15, 0.003, 3.12).
- 증거 id: `body`, `calendar`, `recorder`, `photo`, `phone`, `idcard`, `cups`, `scrawl`.
- 주의: CCTV 후처리 셰이더가 화면을 밝게/탈색시킴 → 밝은 피부/천 알베도는 하얗게 날아감. 알베도는 어둡게 잡을 것.

## 4. Blender 제작 프롬프트

### 공통
- 단위 미터, Z-up 작업, glTF 2.0(.glb) 내보내기 "+Y Up", Apply Modifiers.
- 재질은 Principled BSDF만(Base Color / Roughness / Metallic / Normal). 텍스처: 시신 2K, 가구 1K.
- 폴리곤: 시신 30–60k tris, 가구 개당 1–8k.
- 오브젝트 이름: `COL_` 충돌용 단순 박스(렌더 안 함), `INSPECT_<id>` 조사 범위 박스, `CAM_<id>` 조사 카메라(빈 오브젝트).

### victim_body.glb — 네이선 콜 (설정 변경 금지)
- 남성, 41세, 약 178cm, 야간 경비원. 남색 경비원 셔츠, 어두운 바지.
- **왼쪽 눈썹 바깥 1/3을 대각선으로 지나는 약 2cm 오래된 흉터** — 조사 시 보여야 함 (Aaron과 같은 위치라는 단서).
- 사인: 뒤통수 둔기 외상, 방어흔 거의 없음. 문 쪽으로 쓰러짐.
- 자세: 바로 누움, 머리는 문 쪽(+X), 얼굴은 왼쪽으로 10–15° 돌아감. 왼팔은 시트 밖으로, 손바닥 위, 손가락 반쯤 굽힘.
- 창백한 피부, 시반, 반쯤 뜬 눈. 과장된 고어 금지, 사실적이되 절제.
- 시트 2종: `victim_sheet`(전체 덮음), `victim_sheet_pulled`(조사 시 얼굴 쪽만 살짝 젖힌 상태). 같은 파일 안에 두고 게임에서 전환.
- 원점: Blender (X −3.10, Y −3.15, Z 0), Z 회전 0.08 rad — 또는 원점 (0,0,0)에 만들고 게임 manifest에서 배치.

### blood_decals.glb
- 머리 아래 마른 혈흔 웅덩이(가장자리 불규칙, 중심 어둡고 광택 약간), 바닥 번짐/튄 자국 몇 개. 얇은 평면 + 알파 텍스처, 바닥에서 2–3mm 위.

### 이후 순서
아파트 셸 → 가구(소파, 커피테이블, 식탁, 주방, 냉장고, TV, 침대) → 증거물(녹음기, 사진 `photo_face` 재질, 휴대폰 `screen` 재질, 신분증 `card_face` 재질, 컵, 달력) → 경찰 소품(폴리스라인, 증거 번호표, 조명).

## 5. 새 세션 시작 방법

```
cd krevlis
git pull
```
그리고 새 세션에: "docs/HANDOFF.md 읽고 이어서 해줘. 먼저 계획부터 보여줘."

## 6. claude.ai 아티팩트 (타이틀 화면/게임 미리보기)

- 아티팩트는 세션이 아니라 **사용자 계정**에 붙어 있음 → 새 세션에서도 그대로 이어서 갱신 가능.
- slug: `d6c1cc85-3bc5-4406-b638-236a134c9277` (제목 KREVLIS, 공개, 마지막 버전 1797866715-4ccd, https://claude.ai/artifact/TX7JE2Ez6WWss7oH4y35vv). 옛 slug `261cc44c-…`는 없어짐
- **GitHub에 올릴 때마다 아티팩트도 같이 갱신** (사용자 요청).
- 아티팩트 서버는 `.glb`를 받지 않고, 페이지는 자기 파일만 fetch 가능(data:/blob: fetch 차단). → `build:artifact`가 모델을 `assets/models/<이름>.glb.json`(`{"glb": base64}`)으로 감싸고, 로더가 직접 받아 메모리에서 풀어 parse함. 텍스처는 `<img>`(TextureLoader)로 읽음. 임시 모델도 아티팩트에서는 표시됨. 게시는 `dist-artifact` 파일 그대로(README.md 제외 가능), 공개 상태라 shared_live "public" 필요.
- 2026-12-11 새 아티팩트로 옮김. 옛 slug `a4824cab-…`는 사용자가 삭제 예정 — 쓰지 말 것.
- 새 아티팩트는 비공개(owner)로 만들어짐. 공개 여부는 사용자가 직접 설정.
- **새로 만들지 말고 반드시 이 slug에 덮어쓰기.**
- 갱신 방법: `npm run build:artifact` → `dist-artifact` 폴더를 claude-artifacts 도구 `publish_files`로 mode `replace` 게시 (`get_artifact`로 현재 버전을 base_version으로 사용).
- 새 세션에 claude-artifacts 도구가 없으면 아티팩트 갱신은 클라우드 세션에서 진행.
