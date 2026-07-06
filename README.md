# MapleBoss

메이플스토리 주간 보스 결정석 및 물욕템 수익 계산 웹앱입니다.

## 실행

정적 파일이지만 `bosses.json`을 `fetch`로 불러오므로 로컬 서버로 실행하는 것을 권장합니다.

```bash
python -m http.server 5173
```

브라우저에서 `http://localhost:5173`을 열면 됩니다.

## 구조

```text
MapleBoss/
  index.html
  style.css
  script.js
  data/
    bosses.json
```


## 데이터 갱신

결정석 가격이나 난이도가 바뀌면 `data/bosses.json`만 수정하세요.
앱은 JSON의 `bosses[].difficulties[].price` 값을 기준으로 자동 계산합니다.

## 저장 방식

현재 버전은 `LocalStorage`를 사용합니다. `script.js`의 저장/로드 함수만 교체하면 Firebase나 DB 기반 저장소로 확장할 수 있습니다.
