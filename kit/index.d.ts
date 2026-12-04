declare module "*/coral-book-4d.js" {
  import type { Object3D, Mesh, BufferGeometry, Material, ShaderMaterial, LineBasicMaterial,
    MeshBasicMaterial, Curve, Vector3, Scene, WebGLRenderer, OrthographicCamera, GridHelper } from 'three';
  import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

  export type MaterialPreset = 'paper' | 'puck' | 'hazard' | 'accent' | 'muted';
  interface Palette { cap?: string; side?: string; hatch?: string; ink?: string }
  export type MaterialOptions = MaterialPreset | (Palette & {
    preset?: MaterialPreset; light?: Palette; dark?: Palette; alpha?: number;
    space?: 'screen' | 'world'; contourStep?: number;
  });
  export interface StateHandlers {
    onHoverState?(index: number): void;
    onSelectState?(index: number): void;
    onOrbitStart?: (() => void) | null;
  }
  export interface CameraPose {
    target?: [number, number, number] | Vector3;
    radius?: number;
    phi?: number;
    theta?: number;
    zoom?: number;
  }
  type Point = [number, number, number] | Vector3;
  interface ProjectedNote { pos: Point; text: string; alpha?: number; kind?: 'callout' | 'pin' | 'edge' }
  export const CORAL_PALETTE: Readonly<{
    ink: string;
    coral: string;
    paper: string;
    hazardCap: string;
    hazardSide: string;
    puckCap: string;
  }>;
  export const ease: (x: number) => number;
  export const ramp: (x: number, a: number, b: number) => number;
  export const invEase: (y: number) => number;
  export class JoinedArc extends Curve<Vector3> {
    constructor(first: Curve<Vector3>, second: Curve<Vector3>, split: number, firstEnd?: number);
    getPoint(t: number, out?: Vector3): Vector3;
  }
  export function createCoralMaterial(options?: MaterialOptions, dpr?: { value: number }): ShaderMaterial;
  export function createTextPlate(text: string, options?: {
    color?: string;
    darkColor?: string;
    sub?: string;
    width?: number;
    height?: number;
    anisotropy?: number;
  }): Mesh;
  export function createCoralStage(host: HTMLElement, options?: {
    spanMin?: number;
    spanAspect?: number;
    home?: [number, number, number];
    offset?: [number, number, number];
    gridSize?: number;
    gridDivisions?: number;
    gridY?: number;
    safeTopRatio?: number;
    safeBottomRatio?: number;
    projection?: 'ortho' | 'perspective';
    fov?: number;
    enablePan?: boolean;
    maxPolarAngle?: number;
    allowPerspective?: boolean;
    ariaLabel?: string;
    onOrbitStart?: (() => void) | null;
    onNeedFrame?: (() => void) | null;
  }): CoralStage;
  export interface CoralStage {
    scene: Scene; camera: OrthographicCamera; renderer: WebGLRenderer; canvas: HTMLCanvasElement;
    orbit: OrbitControls; grid: GridHelper; line: LineBasicMaterial; ghostFill: MeshBasicMaterial;
    ghostEdge: LineBasicMaterial; dpr: { value: number }; readonly cameraMoving: boolean; readonly active: boolean;
    markDirty(): void;
    onNeedFrame(fn: () => void): () => void;
    material(opts?: MaterialOptions): ShaderMaterial;
    solid(parent: Object3D, geometry: BufferGeometry, material: Material, outline?: LineBasicMaterial): Mesh;
    dropShadow(parent?: Object3D): Mesh;
    arc(curve: Curve<Vector3>, opts?: { parent?: Object3D; segments?: number; radialSegments?: number; radius?: number; color?: string }): {
      tube: Mesh; tip: Mesh; update(progress: number, opacity?: number, startLift?: number, endLift?: number): void;
    };
    carrier(geom: BufferGeometry, opts?: { parent?: Object3D; paint?: Material; width?: number; height?: number }): {
      mesh: Mesh; shadow: Mesh; update(position: Vector3, size: number, ground: number): void;
    };
    bar(opts?: { parent?: Object3D; geom?: BufferGeometry; paint?: Material; outline?: LineBasicMaterial;
      x?: number; z?: number; width?: number; gain?: number }): { mesh: Mesh; ghost: Mesh; update(value: number, baseline?: number, floor?: number): void };
    surface(opts?: { nx?: number; nz?: number; xRange?: [number, number]; zRange?: [number, number];
      parent?: Object3D; paint?: Material | null; gridLines?: boolean; color?: string; darkColor?: string; opacity?: number }): {
      mesh: Mesh; wire: Object3D | null; material: Material;
      update(heightFn: (x: number, z: number, u: number, v: number) => number): void;
    };
    ribbon(opts?: { segments?: number; parent?: Object3D; color?: string; darkColor?: string; opacity?: number; fillOpacity?: number }): {
      strip: Mesh; line: Object3D;
      update(tipFn: (u: number, index: number) => [number, number, number], baseFn?: ((u: number, index: number) => [number, number, number]) | null, opacity?: number): void;
    };
    clipPlane(opts?: { axis?: 'x' | 'y' | 'z'; initial?: number; size?: [number, number]; parent?: Object3D; color?: string }): {
      plane: any; frame: Object3D; setPosition(val: number, visible?: boolean): void;
    };
    dragHandle(mesh: Object3D, opts?: {
      planeNormal?: [number, number, number]; planePoint?: [number, number, number];
      onStart?(hit: Vector3): void; onDrag?(hit: Vector3, start: Vector3): void; onEnd?(): void;
    }): () => void;
    compass(opts?: false | { mode?: 'axes' | 'board'; labels?: string[]; visible?: boolean }): {
      setVisible(v: boolean): void;
      update(next?: { mode?: 'axes' | 'board'; labels?: string[]; visible?: boolean }): void;
      dispose(): void;
    };
    getHandleScreenRects(): Array<{ x: number; y: number; r: number }>;
    setProjection(mode: 'ortho' | 'perspective'): void;
    getProjection(): 'ortho' | 'perspective';
    measure3D(): { spanX: number; spanY: number; spanZ: number; aspect3D: number; projection: 'ortho' | 'perspective' };
    readonly allowPerspective: boolean;
    pick<T extends Object3D>(targets: T[], handlers?: { onHover?(object: T | null): void; onSelect?(object: T): void }): () => void;
    projectNotes(items: ProjectedNote[]): void;
    projectNote(pos: Point | null, text: string, alpha: number): void;
    view(name: string): void;
    focusOn(point: Point, opts?: { blend?: number; zoom?: number | null; force?: boolean }): void;
    setCamera(pose?: CameraPose): void;
    getCamera(): { target: [number, number, number]; radius: number; phi: number; theta: number; zoom: number };
    stepCamera(now: number): boolean; render(): void; theme(dark: boolean): void; dispose(): void;
  }
  export type CoralStateHandlers = StateHandlers & { safeTopRatio?: number; safeBottomRatio?: number };
  export function createCoralBoard(host: HTMLElement, states: { id: number; x: number; z: number; hazard?: boolean }[],
    actions: number[][], handlers?: CoralStateHandlers): {
    draw(frame: any, now: number, changed: boolean): boolean; view(name: string): void;
    focusOn(point: Point, opts?: { blend?: number; zoom?: number | null; force?: boolean }): void;
    setCamera(pose?: CameraPose): void;
    getCamera(): { target: [number, number, number]; radius: number; phi: number; theta: number; zoom: number };
    stage: CoralStage;
    theme(dark: boolean): void;
    readonly cameraMoving: boolean; readonly active: boolean; dispose(): void;
  };
  export function enhanceScrollables(container: HTMLElement, rootHost?: HTMLElement, signal?: AbortSignal): void;
  export function mountCoralBook(root: HTMLElement, spec: {
    title: string;
    breadcrumb: string;
    source: string;
    intro: string;
    createStage: (host: HTMLElement, handlers: StateHandlers) => any;
    sections: Array<{
      id: string;
      number: string;
      title: string;
      figure: string;
      guide: string;
      html: string;
      time?: number;
      timeRange?: [number, number];
      demo?: [number, number];
      phaseLabel?: string;
      autoPlay?: boolean;
      compass?: false | { mode?: 'axes' | 'board'; labels?: string[]; visible?: boolean };
      legend?: Array<{ key: string; label: string }>;
      relation?: { kind: 'parallel' | 'derives'; from?: string; carriesOver?: string; adds?: string };
    }>;
    timeMode?: 'cumulative' | 'section-loop';
    trackLabel?: string;
    chartDefaultOpen?: boolean;
    compass?: false | { mode?: 'axes' | 'board'; labels?: string[]; visible?: boolean };
    sectionForTime?: (t: number) => number;
    initialPhaseLabel?: string;
    legend?: Array<{ key: string; label: string }>;
    ghostLegend?: string;
    ghostLabel?: string;
    readout?: (frame: any) => string;
    liveEquation?: (frame: any, ghost: boolean) => string;
    presets?: Array<{ label: string; patch: Record<string, any>; ghost?: boolean; time?: number; section?: string; sections?: string[]; active?: (snapshot: any) => boolean }>;
    activeConditions?: (snapshot: any, baseline?: any) => Array<{ label: string; reset?: Record<string, any>; section?: string; sections?: string[] }>;
    divergenceStep?: (snapshot: any, baseline?: any) => number | null;
    chart?: (snapshot: any, baseline: any, ghost: boolean) => {
      title?: string;
      xAxis?: { label?: string; ticks?: string[] };
      yAxis?: { label?: string; min?: number; max?: number };
      scrub?: 'time' | 'none' | { param: string; min: number; max: number; step?: number };
      markerValue?: number;
      series: Array<{ label: string; values: number[]; baseValues?: number[] | null; color?: string }>;
    } | null;
    glossary?: Record<string, { title: string; body: string; section?: string; sectionNumber?: string }>;
    coverage?: Array<{ kind: string; label: string; section: string }>;
    tickLabels?: string[];
    chapters?: Array<{ title: string; href: string; active?: boolean }>;
    bind?: (reader: HTMLElement, api: any) => { refresh?: (snapshot: any, meta?: { ghost: boolean; baseline: any }) => void; time?: (t: number) => void; state?: (index: number) => void } | void;
  }): any;
}

declare module "*/film-book.js" {
  import type { CameraPose, StateHandlers } from "*/coral-book-4d.js";

  export interface FilmBeatDirectResult {
    modelTime?: number;
    params?: Record<string, any>;
    ghost?: boolean;
    selected?: number;
    action?: { from: number; action: number; u: number } | null;
    camera?: CameraPose | null;
    phaseLabel?: string;
    overlay?: { formula?: string; live?: string; caption?: string };
  }

  export interface FilmBeat {
    id: string;
    section: string;
    shortTitle?: string;
    title: string;
    duration: number;
    checkpoint?: {
      at?: number;
      prompt: string;
      options: string[];
      answer: number;
      explain: string;
    };
    direct: (p: number, ctx: { beat: FilmBeat & { index: number; start: number; end: number }; time: number; totalDuration: number }) => FilmBeatDirectResult;
  }

  export interface FilmStage {
    readonly snapshot?: any;
    readonly cameraMoving?: boolean;
    readonly active?: boolean;
    onNeedFrame?: (fn: () => void) => () => void;
    allows?: (from: number, action: number, overrideParams?: Record<string, any> | null) => boolean;
    renderFrame: (ctx: {
      time: number;
      params: Record<string, any>;
      action: { from: number; action: number; u: number } | null;
      ghost: boolean;
      selected: number;
      camera: CameraPose | null;
      beat: FilmBeat;
      localP: number;
      now: number;
    }) => any;
    stepIdle?: (now: number) => boolean;
    view?: (name: string) => void;
    setTheme?: (dark: boolean) => void;
    dispose?: () => void;
  }

  export interface FilmBookSpec {
    title: string;
    breadcrumb?: string;
    source?: string;
    intro?: string;
    defaultSplit?: number;
    cameraPresets?: string[];
    createStage: (host: HTMLElement, handlers: StateHandlers) => FilmStage;
    beats: FilmBeat[];
    sections: Array<{ id: string; number: string; title: string; html: string }>;
    glossary?: Record<string, { title: string; body: string; section?: string; sectionNumber?: string }>;
    coverage?: Array<{ kind: string; label: string; section: string }>;
    readout?: (frame: any, params: Record<string, any>) => string;
    bind?: (column: HTMLElement, api: FilmBookApi) => {
      state?: (index: number) => void;
      sync?: (ctx: {
        time: number;
        beat: FilmBeat;
        localP: number;
        params: Record<string, any>;
        ghost: boolean;
        frame: any;
        snapshot: any;
        modelTime: number;
        overrides: boolean;
      }) => void;
    } | void;
  }

  export interface FilmBookApi {
    readonly time: number;
    readonly duration: number;
    readonly playing: boolean;
    readonly beats: Array<FilmBeat & { index: number; start: number; end: number }>;
    readonly snapshot: any;
    readonly frame: any;
    readonly split: number;
    seek(t: number): any;
    play(): void;
    pause(): void;
    jumpToBeat(id: string, autoPlay?: boolean): void;
    setSplit(pct: number): void;
    setCollapsed(val: boolean): void;
    setTheme(mode: boolean | 'light' | 'dark' | null): void;
    selectState(index: number): void;
    overrideParams(patch: Record<string, any>): void;
    overrideGhost(val: boolean): void;
    demoAction(from1: number, action1: number): void;
    clearOverrides(resume?: boolean): void;
    dispose(): void;
  }

  export function mountFilmBook(root: HTMLElement, spec: FilmBookSpec): FilmBookApi;
}
