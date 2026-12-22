# Bazyl Survivors

Rodzinna gra w stylu Vampire Survivors. Bazyl szczeka sam, Ty tylko biegasz i zbierasz chrupki.

**Graj:** https://fiedorowicz.github.io/bazyl/

- Rundy po 7 minut, 3 plansze, 9 broni z ewolucjami, sklepik, ubranka i ranking rodzinny.
- Sterowanie: strzałki lub WASD, pad, palec na ekranie. Esc to pauza, M wycisza muzykę.
- Wspólny ranking i postęp rodziny: Arkusz Google i Apps Script (`Code.gs`). Kod rodzinny z zakładki „Ustawienia” podaje się raz na każdym urządzeniu.
- Bez zasięgu też można grać, wyniki wyślą się później.

Cała gra jest w jednym pliku `index.html`: grafika i dźwięk powstają w kodzie, bez zewnętrznych plików.
Długość rundy ustawia stała `ROUND`, a bronie, wrogowie i fale są w sekcji `DANE GRY`.
