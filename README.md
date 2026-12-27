# SMartSHOP Frontend

Aplikacja kliencka sklepu **SMartSHOP** zbudowana w **Angularze** i **Tailwind CSS**. Współpracuje z backendem `SMartSHOP.Api`.

## Najważniejsze funkcje

- **Katalog produktów** – paginacja, filtrowanie po kategoriach, wyszukiwarka z podpowiedziami.
- **Dostępność i stan magazynowy** – widoczne statusy w katalogu i na stronie produktu (`Brak w magazynie`, `Ostatnie X szt.`, `Dostępne: X szt.`) oraz blokada dodawania niedostępnych pozycji.
- **Reaktywny koszyk** – `CartService` zapisuje koszyk w przeglądarce i pilnuje limitów `stockQuantity` przy dodawaniu i zwiększaniu ilości.
- **Obsługa `409 Conflict` przy składaniu zamówienia** – przy zmianie stanu magazynowego po stronie serwera aplikacja wyświetla komunikat błędu, pobiera aktualną listę produktów i automatycznie synchronizuje koszyk.
- **Autoryzacja (`JWT`)** – logowanie, rejestracja i ochrona widoków zależnie od roli (`User` / `Admin`).
- **Panel administratora** – zarządzanie użytkownikami, kategoriami oraz produktami (w tym edycja `stockQuantity`).

## Stack technologiczny

- Angular (standalone components, Signals, Reactive Forms)
- TypeScript
- RxJS
- Tailwind CSS

## Uruchomienie lokalne

### Wymagania

- Node.js
- Angular CLI
- Uruchomiony backend `SMartSHOP.Api`

### Kroki

1. Przejdź do katalogu projektu:
   ```bash
   cd SMartSHOP_FRONTEND
   ```
2. Zainstaluj zależności:
   ```bash
   npm install
   ```
3. Uruchom serwer deweloperski:
   ```bash
   ng serve
   ```
4. Aplikacja będzie dostępna pod adresem `http://localhost:4200`.

## Powiązane repozytorium

- Backend (ASP.NET Core + PostgreSQL): `SMartSHOP.Api`
