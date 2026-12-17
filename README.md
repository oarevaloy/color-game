# Loyolas

Juego multijugador en línea por turnos para adivinar colores inspirado en **Hues and Cues**, hecho con **React**, **TypeScript**, **Vite** y **Firebase Realtime Database**. Pensado para disfrutarse tanto en computadora como en celular.

**Jugar en vivo (Firebase Hosting):** https://color-game-e66bf.web.app/

## Características

- **Tablero de 480 colores en OKLCH (16 × 30)**: Filas (`A–P`) y columnas (`1–30`) perceptualmente uniformes para distinguir cada tono con claridad.
- **Multijugador en tiempo real con Firebase Realtime Database**: Crea una sala, comparte el enlace de invitación (`#sala=...`) o el código de 4 letras y sincroniza turnos al instante en cualquier red móvil o Wi-Fi para hasta 10 jugadores.
- **Dinámica clásica de Hues & Cues por turnos**:
  1. **Pista 1 (1 palabra)**: Quien da pistas elige 1 de 4 colores secretos y escribe una sola palabra (bloquea nombres básicos de colores y coordenadas).
  2. **Ronda 1**: Los demás colocan su primera ficha en sentido horario en casillas libres.
  3. **Pista 2 (hasta 2 palabras)** y **Ronda 2 (orden inverso)**: Quien da pistas puede afinar la pista o revelar directo; los adivinadores colocan su segunda ficha en orden inverso.
  4. **Revelación con marco 3×3**: Tono exacto = **3 pts**, dentro del marco 3×3 = **2 pts**, borde exterior = **1 pt**, más **1 pt** para quien dio las pistas por cada ficha dentro del marco 3×3 (máx. 9 pts).
- **Optimizado para celulares**: Zoom (`Ajustar`, `1.8×`, `2.6×`), pellizco para acercar, encabezados fijos y selección con confirmación para evitar toques accidentales.
- **Bots opcionales y modo práctica**: Agrega bots a salas pequeñas o practica solo en cualquier momento.

## Desarrollo local

Copia `.env.example` a `.env.local` y coloca tu `VITE_FIREBASE_API_KEY` de Firebase Console:

```bash
cp .env.example .env.local
npm install
npm run dev
```

## Compilación de producción

```bash
npm run build
npm run preview
```
