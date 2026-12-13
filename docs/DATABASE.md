# База данных

PostgreSQL, доступ из приложения только через Prisma ORM (параметризованные запросы).
Схема описана в [`prisma/schema.prisma`](../prisma/schema.prisma), история изменений — в [`prisma/migrations`](../prisma/migrations).

## Диаграмма сущностей

```mermaid
erDiagram
    users ||--o{ orders : "оформляет"
    users ||--o| user_profiles : "имеет"
    orders ||--|{ order_items : "содержит"
    products ||--o{ order_items : "входит в"
    categories ||--o{ products : "включает"

    users {
        int id PK
        varchar(100) name
        varchar(150) email UK
        text password_hash "argon2id"
        text role "user | admin"
    }

    user_profiles {
        int user_id PK, FK
        varchar(30) phone
        varchar(250) address
    }

    categories {
        int id PK
        varchar(100) name UK
        text slug UK
    }

    products {
        int id PK
        varchar(150) name
        int price "CHECK > 0"
        text description
        boolean in_stock
        int category_id FK
        text image_name "имя, созданное сервером"
        text image_mime "image/jpeg | image/png"
        int image_size "до 5 MB"
    }

    orders {
        int id PK
        int user_id FK
        varchar(30) status "new"
        timestamptz created_at
    }

    order_items {
        int order_id PK, FK
        int product_id PK, FK
        int quantity "CHECK > 0"
        int price "цена на момент заказа"
    }
```

## Таблицы

| Таблица | Назначение | Ключи и ограничения |
|---|---|---|
| `users` | покупатели и администраторы | `email` уникален; хранится только хеш пароля |
| `user_profiles` | контактные данные (1:1 с `users`) | PK = FK `user_id` |
| `categories` | категории каталога | `name` и `slug` уникальны |
| `products` | товары | FK `category_id`; `price > 0`; поля изображения заполнены все вместе или пусты (CHECK) |
| `orders` | заказы | FK `user_id`; `created_at` по умолчанию — время создания |
| `order_items` | позиции заказа | составной PK (`order_id`, `product_id`); цена фиксируется при оформлении |

## Решения

- **Цена в позиции заказа копируется** из товара при оформлении: изменение цены позже не меняет старые заказы.
- **Внешние ключи без каскадного удаления**: товар из заказа и категорию с товарами удалить нельзя —
  API отвечает 409, а не теряет историю.
- **Деньги — целые числа** (тенге без дробной части): нет ошибок округления float.
- **Идентификаторы** — `GENERATED ALWAYS AS IDENTITY` (базовая миграция `0_init`).

## Миграции

| Миграция | Изменение |
|---|---|
| `0_init` | исходная схема: таблицы, внешние ключи, CHECK-ограничения |
| `20261107184309_add_product_description` | `products.description` |
| `20261107184518_add_category_slug` | `categories.slug` (уникальный) |
| `20261111082355_add_user_auth_fields` | `users.password_hash`, `users.role` |
| `20261116005116_add_product_image` | поля изображения товара и CHECK на их согласованность |

В production миграции применяет только `npx prisma migrate deploy` (не создаёт новых и не сбрасывает базу).
