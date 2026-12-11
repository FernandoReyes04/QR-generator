# QR Local

Generador de códigos QR **100% estáticos, permanentes y offline**.

No utiliza servidores, redirecciones ni suscripciones: el contenido se codifica directamente dentro del código QR.

## Uso

Abre `index.html` directamente en cualquier navegador (doble clic) o sírvelo localmente:

```bash
python -m http.server 8765
```

## Tipos soportados

- **Google Maps** (enlace, coordenadas `lat, lng` o dirección)
- **Banco / CLABE (México)** — Validación automática de CLABE (18 dígitos) y detección automática de banco en 3 modos:
  - *Tarjeta con botón copiar* (`pago.html` vía GitHub Pages, 1 clic para copiar CLABE y concepto)
  - *Texto directo* (100% offline)
  - *Solo CLABE* (100% offline)
- **Enlace / URL**
- **Texto libre**
- **Archivo de texto** (`.txt`, `.vcf`, `.json`, `.csv`, `.md`, `.url`)
- **Wi-Fi**
- **Contacto (vCard)**
- **WhatsApp**
- **Teléfono**
- **SMS**
- **Email**
- **Evento de calendario (iCal)**

## Funciones

- Exportación en **PNG** (hasta 2048×2048 px), **SVG vectorial** y copiado al portapapeles.
- Estilos de módulos: Clásico, Suave (redondeado) y Puntos.
- Etiqueta opcional debajo del QR y alerta automática de contraste.
- Tema claro / oscuro e historial local en `localStorage`.
