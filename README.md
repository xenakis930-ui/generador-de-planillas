# Generador de Planillas y Boletas

Aplicación de escritorio (Electron) para gestionar planillas de remuneraciones y generar boletas de pago.

## Requisitos
- Node.js 18+
- npm

## Instalación
```bash
npm install
```

## Ejecutar en desarrollo
```bash
npm start
```
o
```bash
npm run dev
```

## Compilar instalador (Windows)
```bash
npm run dist
```
El instalador se genera en `dist/`.

## Versión portable
Se puede copiar la carpeta `dist-portable/GeneradorPlanillas/` a otra PC y ejecutar `Generador de Planillas.exe`.

## Datos
Los datos se guardan localmente en la carpeta de usuario (AppData). Se realizan respaldos diarios automáticamente.
