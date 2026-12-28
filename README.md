# Generador de Planillas y Boletas

Aplicación de escritorio (Electron) para gestionar planillas de remuneraciones y generar boletas de pago de la Municipalidad Distrital de Pachía.

## Descargar el instalador (Windows)

Descarga la última versión desde la sección de **Releases** del repositorio:

https://github.com/xenakis930-ui/generador-de-planillas/releases/latest

Ejecuta el archivo `Generador de Planillas y Boletas Setup ...exe` y sigue las instrucciones del asistente.

## Requisitos para desarrollo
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
El instalador NSIS se genera en `dist/`.

## Datos
Los datos se guardan localmente en la carpeta de usuario (AppData). Se realizan respaldos diarios automáticamente.
