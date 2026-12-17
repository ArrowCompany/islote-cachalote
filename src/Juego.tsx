import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as PE, ReactNode } from 'react';
import { dibujarTablero } from './tablero';
import type { Modo } from './tablero';
import Juego3D from './Juego3D';
import type { Control3D } from './vista3d/escena';
import type { PiezasVista } from './vista3d/piezas3d';
import type { CartaVuelo } from './vista3d/vuelo3d';
import './juego.css';

type Punto = { x: number; y: number };
type Props = { modo?: Modo; semilla?: number; overlay?: ReactNode; fondo?: ReactNode; sinBallena?: boolean; flotante?: boolean; mesa?: boolean; piezas?: PiezasVista | null; controlRef?: React.MutableRefObject<Control3D | null>; dados?: [number, number] | null; evento3d?: { id: number; dados: [number, number]; cartas: CartaVuelo[] } | null };
const INICIO = { x: 0, y: 0, k: 1 };
// Vista inclinada tipo mesa (como la cámara "Mesa 55°" de Overdrive)
const GRADOS = 55;
const ESCORZO = 0.62;
const leerInclinada = () => {
  try { return localStorage.getItem('vista55') === '1'; } catch { return false; }
};

export default function Juego({ modo: modoFijo, semilla: semillaFija, overlay, fondo, sinBallena, flotante, mesa, piezas, controlRef, dados, evento3d }: Props) {
  const fijo = modoFijo !== undefined && semillaFija !== undefined;
  const [tam, setTam] = useState<'p' | 'g'>('p');
  const [forma, setForma] = useState<'cachalote' | 'catan'>('cachalote');
  const modoLibre: Modo = forma === 'catan' ? (tam === 'p' ? 'cp' : 'cg') : tam;
  const [semillaLibre, setSemillaLibre] = useState(11);
  const [vista, setVista] = useState(INICIO);
  const [inclinada, setInclinada] = useState(leerInclinada);
  // Vista 3D: ocultada temporalmente para centrarse en el 2D.
  // Para reactivarla, cambia a: const [vista3d, setVista3d] = useState(true);
  // y restaura el boton: {TRES_D_HABILITADO && <button ...>3D</button>}
  const [vista3d, setVista3d] = useState(false);
  const control3d = useRef<Control3D | null>(null);
  const modo: Modo = modoFijo ?? modoLibre;
  const semilla: number = semillaFija ?? semillaLibre;
  const svg = useMemo(() => dibujarTablero(modo, semilla, !sinBallena), [modo, semilla, sinBallena]);
  const punteros = useRef(new Map<number, Punto>());
  const inicios = useRef(new Map<number, Punto>());
  const capturados = useRef(new Set<number>());
  const distAnterior = useRef(0);
  const visorRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const zoom = (factor: number) => {
    // En 3D los botones mueven la cámara de Three.js.
    if (vista3d) {
      control3d.current?.acercar(factor);
      return;
    }
    setVista((v) => ({ ...v, k: Math.min(4, Math.max(mesa ? 0.2 : 0.5, v.k * factor)) }));
  };

  const alternarInclinada = () => {
    const nueva = !inclinada;
    setInclinada(nueva);
    setVista((v) => ({ ...v, x: 0, y: 0 }));
    try { localStorage.setItem('vista55', nueva ? '1' : '0'); } catch { /* sin almacenamiento */ }
  };

  const centrar = () => {
    if (vista3d) control3d.current?.reiniciar();
    else setVista(INICIO);
  };


  const verMesa = () => {
    const visor = visorRef.current, sv = svgRef.current;
    if (!visor || !sv) return;
    const esc = sv.clientWidth / 860;
    const k = Math.min(visor.clientWidth / (1560 * esc), visor.clientHeight / (1130 * esc), 1);
    setVista({ x: 0, y: 0, k: Math.max(0.2, k) });
  };

  const alPresionar = (e: PE<HTMLDivElement>) => {
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    inicios.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      distAnterior.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const alMover = (e: PE<HTMLDivElement>) => {
    const p = punteros.current.get(e.pointerId);
    if (!p) return;
    if (!capturados.current.has(e.pointerId)) {
      const ini = inicios.current.get(e.pointerId);
      const lejos = ini ? Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 8 : true;
      if (!lejos && punteros.current.size === 1) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      capturados.current.add(e.pointerId);
    }
    if (punteros.current.size === 1) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      setVista((v) => ({ ...v, x: v.x + dx, y: v.y + dy / (inclinada ? ESCORZO : 1) }));
    }
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (distAnterior.current) zoom(d / distAnterior.current);
      distAnterior.current = d;
    }
  };
  const alSoltar = (e: PE<HTMLDivElement>) => {
    punteros.current.delete(e.pointerId);
    inicios.current.delete(e.pointerId);
    capturados.current.delete(e.pointerId);
  };
  const cambiar = (m: 'p' | 'g') => { setTam(m); setVista(INICIO); };

  return (
    <div className="juego">
      {flotante && (
        <div className="zoom-flotante">
          <button onClick={() => zoom(1.25)}>+</button>
          <button onClick={() => zoom(0.8)}>−</button>
          <button onClick={centrar}>⟲</button>
          {mesa && !vista3d && <button onClick={verMesa} title="Ver toda la mesa">🗺</button>}
          {!vista3d && (
            <button
              className={inclinada ? 'act' : ''}
              style={{ fontSize: 13 }}
              onClick={alternarInclinada}
              title={inclinada ? 'Volver a la vista desde arriba' : 'Vista inclinada de 55°'}
              aria-pressed={inclinada}
            >
              55°
            </button>
          )}
        </div>
      )}
      <div className={flotante ? 'barra oculta' : 'barra'}>
        {!fijo && (
          <>
            <button className={tam === 'p' ? 'on' : ''} onClick={() => cambiar('p')}>3 o 4 jugadores</button>
            <button className={tam === 'g' ? 'on' : ''} onClick={() => cambiar('g')}>5 o 6 jugadores</button>
            <button className={forma === 'cachalote' ? 'on' : ''} onClick={() => setForma('cachalote')}>🐋 Cachalote</button>
            <button className={forma === 'catan' ? 'on' : ''} onClick={() => setForma('catan')}>🏝️ Tipo Catan</button>
          </>
        )}

        <button className="on" onClick={() => zoom(1.25)}>+</button>
        <button className="on" onClick={() => zoom(0.8)}>−</button>
        <button className="on" onClick={centrar}>Centrar</button>
        {!vista3d && <button className="on" onClick={alternarInclinada}>{inclinada ? 'Vista desde arriba' : 'Vista 55°'}</button>}
        {!fijo && (
          <button className="on" onClick={() => setSemillaLibre(Math.floor(Math.random() * 2147483646) + 1)}>🎲 Mapa aleatorio</button>
        )}
      </div>
      <div
        className={inclinada && !vista3d ? 'visor inclinado' : 'visor'}
        ref={visorRef}
        onPointerDown={vista3d ? undefined : alPresionar}
        onPointerMove={vista3d ? undefined : alMover}
        onPointerUp={vista3d ? undefined : alSoltar}
        onPointerCancel={vista3d ? undefined : alSoltar}
        onWheel={vista3d ? undefined : (e) => zoom(e.deltaY < 0 ? 1.1 : 0.9)}
      >
        {vista3d ? (
          <Juego3D
            modo={modo}
            semilla={semilla}
            piezas={piezas}
            dados={dados}
            evento3d={evento3d}
            onListo={(c) => {
              control3d.current = c;
              if (controlRef) controlRef.current = c;
            }}
            onFallo={() => setVista3d(false)}
          />
        ) : (
          <svg
            className="tablero"
            ref={svgRef}
            viewBox="0 0 860 670"
            style={{ overflow: 'visible', transform: `${inclinada ? `rotateX(${GRADOS}deg) ` : ''}translate(${vista.x}px, ${vista.y}px) scale(${vista.k})` }}
          >
            {fondo}
            <g dangerouslySetInnerHTML={{ __html: svg }} />
            {overlay}
          </svg>
        )}
      </div>
    </div>
  );
}
