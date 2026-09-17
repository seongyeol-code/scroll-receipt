# 캐릭터 이미지 (ROLLI)

칭호에 붙는 캐릭터 이미지를 여기에 둔다.

```
dev.png  fitness.png  cooking.png  sports.png  humor.png  gaming.png
music.png  study.png  beauty.png  economy.png  travel.png  news.png
multiverse.png
```

- 투명 배경 PNG (또는 SVG)
- 정사각형 512 × 512, 13개 전부 동일한 여백
- 파일명은 `categories.slug` 와 일치해야 한다 (멀티버스만 `multiverse`)

**파일을 넣은 뒤 `src/components/receipt-card.tsx` 의 `AVAILABLE_CHARACTERS`
에 해당 slug 를 추가해야 화면에 나온다.** 목록에 없으면 이미지 없이 칭호만
표시되므로, 일부만 준비돼도 문제없이 배포할 수 있다.
