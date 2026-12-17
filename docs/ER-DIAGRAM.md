# ER-диаграмма

```mermaid
erDiagram
    ALBUMS ||--o{ PHOTOS : contains
    ALBUMS {
        INTEGER id PK
        TEXT name
    }
    PHOTOS {
        INTEGER id PK
        INTEGER album_id FK
        TEXT filename
        TEXT caption
        TEXT tags
        TEXT created_at
    }
```

Один альбом содержит много фотографий. `album_id` связывает фотографию с альбомом. При удалении альбома его фотографии удаляются автоматически.
