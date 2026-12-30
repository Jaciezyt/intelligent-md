# Official Kits Guide

[Getting Started](getting-started.md) · [Components & UI Libraries](components.md) · [Streaming & Error Recovery](streaming.md) · [Actions, Services & Model Integration](actions-services.md) · [API Reference](api.md)

The repository provides two optional domain-view kits under `kits/`: `@intelligent-md/map` and `@intelligent-md/function-plot`. Both share framework-agnostic contracts and computation logic, with separate **Vue 3** and **React** view entrypoints (the React entrypoint has zero Vue dependencies, and the Vue entrypoint has zero React dependencies).

---

## 1. General Function Plotter `@intelligent-md/function-plot`

Supports plotting 1–4 mathematical function curves and up to 6 interactive parameter sliders via declarative JSON in documents. Includes a safe numerical expression parser (never calls `eval` or `Function`), automatic discontinuity/pole gap sampling, and a pure SVG canvas supporting mouse and keyboard arrow-key point inspection.

### Subpath Exports

| Import Path | Target Environment | Primary Exports |
| --- | --- | --- |
| `@intelligent-md/function-plot` | Vue 3 | `functionPlotView`, `Plot`, `functionPlotContract`, `expressionSyntax`, `parameterNames`, `compileExpression`, `samplePlot`, `ticks`, `formatNumber` |
| `@intelligent-md/function-plot/react` | React 18/19 | `functionPlotView`, `Plot`, `functionPlotContract`, `expressionSyntax`, `parameterNames` |
| `@intelligent-md/function-plot/view` | Vue 3 (without default canvas) | `functionPlotView`, `Curve`, `Parameter`, `PlotProps` |
| `@intelligent-md/function-plot/canvas` | Vue 3 | `Plot` |
| `@intelligent-md/function-plot/contract` | Framework-agnostic / Server | `functionPlotContract`, `expressionSyntax`, `parameterNames` |
| `@intelligent-md/function-plot/expression` | Framework-agnostic / Server | `compileExpression` |
| `@intelligent-md/function-plot/plot` | Framework-agnostic / Server | `samplePlot`, `ticks`, `formatNumber` |

### Integrating in React

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { functionPlotView, Plot } from '@intelligent-md/function-plot/react'

const runtime = createIntelligentMD({
  components: {
    Button: { component: 'button', events: { press: 'onClick' } },
    Slider: MySlider,
    FunctionPlot: {
      ...functionPlotView(),
      // Optional: enable streaming preview with atomic updates for complete curve expressions and parameter items
      preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
    }
  }
})

// Provide private Plot and Text via ui at render time (not exposed to the model contract)
// You can also override them explicitly in functionPlotView({ Plot, Slider, Button, Text })
<IntelligentMarkdown session={session} ui={{ Plot, Text: 'strong' }} />
```

### Integrating in Vue 3

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'

const runtime = createIntelligentMD({
  components: {
    Button: { component: 'button', events: { press: 'click' } },
    Slider: MyVueSlider,
    FunctionPlot: {
      ...functionPlotView(),
      preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
    }
  }
})
// Pass :ui="{ Plot, Text: 'strong' }" when rendering
```

### Document Usage Example

Drag parameters $a$ and $b$ or scrub along the axes below to try `@intelligent-md/function-plot` live:

```mdx live title="Interactive FunctionPlot Demo"
<FunctionPlot
  title="Parabola $y = ax^2 + bx$"
  curves={[{"expression":"a*x^2 + b*x","label":"$y = ax^2 + bx$"}]}
  parameters={[
    {"name":"a","min":-3,"max":3,"value":1,"step":0.25},
    {"name":"b","min":-4,"max":4,"value":0,"step":0.5}
  ]}
  xMin={-5}
  xMax={5}
  yMin={-10}
  yMax={10}
  cursor={2}
/>
```

### Supported Expression Syntax
- Independent variable: `x`; parameter names: `a..z` (excluding `e` and `x`); constants: `pi` (or `π`), `e`.
- Operators: `+` `-` `*` `/` `^` (supports implicit multiplication such as `2x`, `ax^2`, `(x-1)(x-3)`).
- Unary functions: `sin` `cos` `tan` `asin` `acos` `atan` `sinh` `cosh` `tanh` `sqrt` `cbrt` `abs` `exp` `ln` `log` `log10` `log2` `floor` `ceil` `round` `sign`.
- Binary functions: `min` `max` `pow` `atan2`; piecewise conditional: `if(cond, thenExpr, elseExpr)` (supports `<` `<=` `>` `>=` `==` `!=`).

### React `Plot` SVG CSS Theme Variables

The React `Plot` component supports customizing colors via CSS variables:
- `--imd-plot-curve-1` – `--imd-plot-curve-4`: colors for curves 1–4 and their readout values
- `--imd-plot-axis`: coordinate axis color
- `--imd-plot-grid`: grid line color
- `--imd-plot-cursor`: dashed inspection cursor line color
- `--imd-plot-surface`: stroke background color for inspection dots

---

## 2. Map Kit `@intelligent-md/map`

Provides a declarative `<Map>` contract supporting `markers` POIs, `routes` polylines, `place`, `zoom`, `bind="zoom"` two-way zoom sync, `flyTo` and `fitBounds` actions, optional `geocode` service, container-size readiness waiting, and failure retry.

### Subpath Exports

| Import Path | Target Environment | Primary Exports |
| --- | --- | --- |
| `@intelligent-md/map` | Vue 3 | `mapContract`, `mapFallback`, `placeInput`, `point`, `mapView`, `createMapCanvas`, `createMapView` |
| `@intelligent-md/map/react` | React 18/19 | `mapContract`, `mapFallback`, `placeInput`, `point`, `mapView`, `createMapCanvas`, `createMapView` |
| `@intelligent-md/map/view` | Vue 3 (without DOM SDK bridge) | `mapView`, `MapController` |
| `@intelligent-md/map/canvas` | Vue 3 | `createMapCanvas`, `createMapView`, `MapAdapter`, `MapFactory` |
| `@intelligent-md/map/contract` | Framework-agnostic / Server | `mapContract`, `mapFallback`, `placeInput`, `point`, `Point`, `Bounds`, `MapMarker`, `MapRoute`, `MapDrawing`, `MapColor`, `MapProps` |
| `@intelligent-md/map/providers` | Shared Vue / React, lazy-loads SDKs | `createGoogleMap`, `createMapboxMap`, `createAMap`, `createAppleMap`, `MapFactory`, `MapAdapter`, `MapController` |
| `@intelligent-md/map/leaflet` | Browser (requires `leaflet`) | `createOpenStreetMap`, `addOpenStreetMap`, `createLeafletMap` |

### Letting the Model Mark Places and Draw Routes

Once the map view is registered, `runtime.generatePrompt({ format })` lists the JSON schemas and constraints for `markers` and `routes` under the map's `props`. The model outputs only data, while the Vue and React views handle rendering. Both props can be used independently or together without a `geocode` service.

The MDX and MDC snippets below represent the same illustrative route. Coordinates are for demonstration only.

```mdx
<Map
  markers={[{"lat":30.261,"lng":120.154,"label":"Broken Bridge","color":"green"},{"lat":30.254,"lng":120.133,"label":"Solitary Hill"}]}
  routes={[{"color":"blue","points":[{"lat":30.261,"lng":120.154},{"lat":30.255,"lng":120.143},{"lat":30.254,"lng":120.133}]}]}
/>
```

```mdc
::map{:markers='[{"lat":30.261,"lng":120.154,"label":"Broken Bridge","color":"green"},{"lat":30.254,"lng":120.133,"label":"Solitary Hill"}]' :routes='[{"color":"blue","points":[{"lat":30.261,"lng":120.154},{"lat":30.255,"lng":120.143},{"lat":30.254,"lng":120.133}]}]'}
::
```

| Prop | Input Rules |
| --- | --- |
| `markers` | Up to 50 points of interest (POIs). Each item requires `lat` and `lng`, with optional `label` (plain text, 1–80 chars) and `color` (defaults to red) |
| `routes` | Up to 8 polylines. Each requires `points` with 2–128 `{ lat, lng }` coordinates in order, with optional `color` (defaults to blue) |
| Coordinates & Colors | Latitude range −90 to 90; longitude range −180 to 180. Colors: `blue`, `green`, `red`, `orange`, `purple` |

When `place` is omitted, a single point centers the map while preserving zoom, and multiple points automatically fit the map bounds. When `place` is specified, geocoding by place name takes precedence. Panning, zooming, or switching the sample basemap does not clear markers. When space is tight, overlapping labels automatically avoid collisions or hide.

**Example Prompt for the Model**

> Using the provided coordinates, mark the start and end points in Map's markers and connect waypoints in order in routes' points. Omit place so the map automatically fits all locations. Ask the user if coordinates are unknown, and explicitly state when approximate values are used for an illustrative route.

Polylines connect coordinates in input order—they do not query roads, plan walking or driving directions, or calculate distance and duration. To follow actual roads, the host can fetch route geometry from a routing service first and pass point-limited polylines to `routes`. For AMap, markers and routes must also use the same coordinate system as the basemap.

### Integrating Third-Party Maps

The host picks a map `factory` and passes it to `createMapView`. All basemaps share the same MDX / MDC markup, zoom state, and actions. SDKs, credentials, and tile URLs stay in host code and never enter the component contract or model prompt.

The browser example below uses `leaflet` to create a session; pass `session` to `IntelligentMarkdown` to display the map. For Vue 3, change the second line's import path to `@intelligent-md/map`.

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { createMapView, mapContract, mapFallback, placeInput, point } from '@intelligent-md/map/react'
import { createOpenStreetMap } from '@intelligent-md/map/leaflet'

const center = { lat: 30.26, lng: 120.16 }
const factory = createOpenStreetMap(center)
const runtime = createIntelligentMD({
  components: {
    Map: { ...mapContract, fallback: mapFallback, component: createMapView(factory) }
  },
  services: {
    geocode: {
      input: placeInput,
      output: point,
      run(input) {
        if ((input as { place: string }).place === 'West Lake') return { lat: 30.25, lng: 120.14 }
        throw new Error('PLACE_NOT_FOUND')
      }
    }
  }
})

const session = runtime.open({ format: 'mdx', documentId: 'tour', initialState: { zoom: 12 } })
session.append('<Map id="tour" place="West Lake" bind="zoom" />')
session.finish()
```

`geocode` is supplied separately by the host and can be backed by your own place directory or an async lookup accepting `signal`. Switching basemaps does not forward place names to map providers automatically. If you only need an initial center, zoom, and `fitBounds`, you can omit `services` and `place`.

#### OpenStreetMap (OSM)

`createOpenStreetMap(center)` uses Leaflet to load standard OSM tiles with contributor attribution and requires no API key. When using public servers, comply with the OSM tile usage policy, preserve attribution, and avoid bulk downloading or offline prefetching.

You can pass a second argument `{ tileUrl, attribution }` to configure your own tile service and attribution. `attribution` accepts HTML, so pass trusted configuration only.

Existing Leaflet instances can call `addOpenStreetMap(map, options)` to add the layer, returning a removable `L.TileLayer`. For custom layers, continue using `createLeafletMap(center, (map, L) => { ... })`.

After running `pnpm dev`, open `?reka&example=map` to load online OSM tiles by default. You can switch to the offline schematic map under "Basemap" while keeping the current position and zoom level. For SSR apps, import `@intelligent-md/map/leaflet` only in the browser.

#### Other Map SDKs

Each snippet below replaces the Leaflet import and `factory` definition in the example above while reusing `center`. Install only the dependency for your chosen provider. `load(signal)` can return an already-initialized SDK object or a Promise; it executes only after the canvas has non-zero dimensions, and multiple instances can share the same SDK. If loading or initialization fails, clicking "Retry map" calls `load` again. Use domain-restricted browser credentials and keep signing keys and server secrets on the server.

**Google Maps JavaScript API** · Install `@googlemaps/js-api-loader` (and optionally `@types/google.maps` for TypeScript). Call `setOptions` once at app startup. Use the optional `mapId` to specify a map style.

```ts
import { setOptions, importLibrary } from '@googlemaps/js-api-loader'
import { createGoogleMap } from '@intelligent-md/map/providers'

setOptions({ key: googleMapsBrowserKey })
const factory = createGoogleMap({ center, load: () => importLibrary('maps') })
```

**Mapbox GL JS** · Install `mapbox-gl`. Pass a public access token; `style` can override the default Mapbox Standard style.

```ts
import 'mapbox-gl/dist/mapbox-gl.css'
import { createMapboxMap } from '@intelligent-md/map/providers'

const factory = createMapboxMap({
  center,
  accessToken: mapboxPublicToken,
  load: async () => (await import('mapbox-gl')).default
})
```

**AMap JS API 2.0** · Install `@amap/amap-jsapi-loader` and configure the security proxy before loading as required by AMap. `mapStyle` can be specified optionally. The initial center, `geocode` results, and `fitBounds` bounds must share the same coordinate system. Mainland China uses GCJ-02; the adapter only handles `[lng, lat]` ordering. AMap's minimum zoom is 2, so set `min` to 2 on bound sliders.

```ts
import { load } from '@amap/amap-jsapi-loader'
import { createAMap } from '@intelligent-md/map/providers'

const factory = createAMap({
  center,
  load: () => load({ key: amapBrowserKey, version: '2.0' })
})
```

**Apple Maps (MapKit JS)** · Install `@apple/mapkit-loader` and provide a MapKit JS token. The adapter converts between canvas width and visible map rect to derive zoom levels. Fractional zoom values from all SDKs are rounded and clamped to 0–18 per the contract.

```ts
import { load } from '@apple/mapkit-loader'
import { createAppleMap } from '@intelligent-md/map/providers'

const factory = createAppleMap({
  center,
  load: () => load({ token: mapKitToken, libraries: ['map'] })
})
```

### Integrating a Custom Map SDK (Implementing `MapAdapter`)

Custom SVG maps or other SDKs can implement the same adapter interface.

```ts
type MapAdapter = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: { lat: number; lng: number }): void
  fitBounds(bounds: { southWest: Point; northEast: Point }): void
  setDrawing?(drawing: MapDrawing): void
  onZoomEnd(listener: () => void): () => void
  resize(): void
  destroy(): void
}
```

Custom canvases can receive the full current drawing payload via `setDrawing({ markers, routes })`, replacing the previous shapes on each call, with two empty arrays clearing the drawing. Legacy adapters that do not implement this method still support zooming and panning without rendering drawings.

Pass `createMapView((container, initialZoom, signal) => adapter)`, which may return synchronously or return `Promise<MapAdapter>`. The third parameter is optional, so existing two-parameter factories continue to work. `createMapCanvas` uses `ResizeObserver` to wait for non-zero container dimensions, aborts pending loads on unmount, and calls `destroy()`. Custom async factories can call `signal?.throwIfAborted()` after loading and before instantiating the map.

### Customizing UI Controls with `mapView()`

If you also want status text and the "Retry map" / "Retry location" buttons to use your host UI library components, use `mapView()` together with `useComponents` / `ui`:

```ts
// Registration
Map: mapView({ MapCanvas: createMapCanvas(myMapFactory) })
// Pass { Text: MyText, Button: MyButton } via renderer ui (or reuse components.Button)
```

### Graceful Degradation
- **Omitting `services.geocode`**: The map still renders normally, supports manual zoom, syncs `bind="zoom"` with sliders, and runs `fitBounds`; `place` and the `flyTo` action, which depend on `geocode`, are automatically disabled.
- **Registering `component: null`**: Displays only the `mapFallback` text (the place name if `place` is present, otherwise "Map unavailable"), makes no service calls, and keeps bound action buttons disabled.
