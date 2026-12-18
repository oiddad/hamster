import * as THREE from 'three';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface FloorZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface RampZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startCoord: number;
  endCoord: number;
  startY: number;
  endY: number;
}

export interface SecretZone {
  id: string;
  name: string;
  description: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  discovered: boolean;
}

export interface CollectibleSeed {
  id: string;
  label: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
  baseY: number;
  phase: number;
}

export type HouseViewMode = 'full' | 'floor1' | 'floor2' | 'xray';
