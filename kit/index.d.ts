declare module "*/coral-book-4d.js" {
  import type { Object3D, Mesh, BufferGeometry, Material, ShaderMaterial, LineBasicMaterial,
    MeshBasicMaterial, Curve, Vector3, Scene, WebGLRenderer, OrthographicCamera, GridHelper } from 'three';
  import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

  export type MaterialPreset = 'paper' | 'puck' | 'hazard' | 'accent' | 'muted';
  interface Palette { cap?: string; side?: string; hatch?: string; ink?: string }
  export type MaterialOptions = MaterialPreset | (Palette & {
    preset?: MaterialPreset; light?: Palette; dark?: Palette; alpha?: number;
  });
  export interface StateHandlers {
    onHoverState?(index: number): void;
    onSelectState?(index: number): void;
  }
  type Point = [number, number, number] | Vector3;
  interface ProjectedNote { pos: Point; text: string; alpha?: number }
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
    ariaLabel?: string;
    onOrbitStart?: (() => void) | null;
  }): CoralStage;
  export interface CoralStage {
    scene: Scene; camera: OrthographicCamera; renderer: WebGLRenderer; canvas: HTMLCanvasElement;
    orbit: OrbitControls; grid: GridHelper; line: LineBasicMaterial; ghostFill: MeshBasicMaterial;
    ghostEdge: LineBasicMaterial; dpr: { value: number }; readonly cameraMoving: boolean;
    markDirty(): void;
    material(opts?: MaterialOptions): ShaderMaterial;
    solid(parent: Object3D, geometry: BufferGeometry, material: Material, outline?: LineBasicMaterial): Mesh;
    dropShadow(parent?: Object3D): Mesh;
    arc(curve: Curve<Vector3>, opts?: { parent?: Object3D; segments?: number; radius?: number; color?: string }): {
      tube: Mesh; tip: Mesh; update(progress: number, opacity?: number, startLift?: number, endLift?: number): void;
    };
    carrier(geom: BufferGeometry, opts?: { parent?: Object3D; paint?: Material; width?: number; height?: number }): {
      mesh: Mesh; shadow: Mesh; update(position: Vector3, size: number, ground: number): void;
    };
    bar(opts?: { parent?: Object3D; geom?: BufferGeometry; paint?: Material; x?: number; z?: number;
      width?: number; gain?: number }): { mesh: Mesh; ghost: Mesh; update(value: number, baseline?: number, floor?: number): void };
    pick<T extends Object3D>(targets: T[], handlers?: { onHover?(object: T | null): void; onSelect?(object: T): void }): () => void;
    projectNotes(items: ProjectedNote[]): void;
    projectNote(pos: Point | null, text: string, alpha: number): void;
    view(name: string): void; stepCamera(now: number): boolean; render(): void; theme(dark: boolean): void; dispose(): void;
  }
  export function createCoralBoard(host: HTMLElement, states: { id: number; x: number; z: number; hazard?: boolean }[],
    actions: number[][], handlers?: StateHandlers): {
    draw(frame: any, now: number, changed: boolean): void; view(name: string): void; theme(dark: boolean): void;
    readonly cameraMoving: boolean; dispose(): void;
  };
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
      demo?: [number, number];
    }>;
    legend?: Array<{ key: string; label: string }>;
    ghostLegend?: string;
    ghostLabel?: string;
    readout?: (frame: any) => string;
    tickLabels?: string[];
    chapters?: Array<{ title: string; href: string; active?: boolean }>;
    bind?: (reader: HTMLElement, api: any) => { refresh?: (snapshot: any) => void; time?: (t: number) => void; state?: (index: number) => void } | void;
  }): any;
}
