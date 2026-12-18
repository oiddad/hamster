export interface BallTheme {
  id: string;
  name: string;
  shellColor: number;
  shellOpacity: number;
  trimColor: number;
  lidColor: number;
  ventColor: number;
  accentHex: string;
}

export interface HamsterFurTheme {
  id: string;
  name: string;
  primaryColor: number;
  bellyColor: number;
  earInnerColor: number;
  accentHex: string;
}

export const BALL_RADIUS = 0.28; // 56cm diameter: cozy hamster-scale in a full-size house!

export const BALL_THEMES: BallTheme[] = [
  {
    id: 'bubblegum',
    name: 'Bubblegum Pink',
    shellColor: 0xff8ec4,
    shellOpacity: 0.2,
    trimColor: 0xff5fa2,
    lidColor: 0xff3d8b,
    ventColor: 0xffb8dc,
    accentHex: '#ff5fa2',
  },
  {
    id: 'classic-clear',
    name: 'Crystal Clear',
    shellColor: 0xdff6ff,
    shellOpacity: 0.16,
    trimColor: 0x38bdf8,
    lidColor: 0x0ea5e9,
    ventColor: 0xbae6fd,
    accentHex: '#38bdf8',
  },
  {
    id: 'mint-splash',
    name: 'Mint Splash',
    shellColor: 0x6ee7b7,
    shellOpacity: 0.2,
    trimColor: 0x10b981,
    lidColor: 0xff7a66,
    ventColor: 0xa7f3d0,
    accentHex: '#10b981',
  },
  {
    id: 'sunny-berry',
    name: 'Sunny Berry',
    shellColor: 0xfde047,
    shellOpacity: 0.2,
    trimColor: 0xf59e0b,
    lidColor: 0xa855f7,
    ventColor: 0xfef08a,
    accentHex: '#f59e0b',
  },
  {
    id: 'starry-lavender',
    name: 'Starry Lavender',
    shellColor: 0xc4b5fd,
    shellOpacity: 0.21,
    trimColor: 0x8b5cf6,
    lidColor: 0x22d3ee,
    ventColor: 0xddd6fe,
    accentHex: '#8b5cf6',
  },
];

export const FUR_THEMES: HamsterFurTheme[] = [
  {
    id: 'cinnamon',
    name: 'Cinnamon',
    primaryColor: 0xd98c45,
    bellyColor: 0xfff3e0,
    earInnerColor: 0xffa6b8,
    accentHex: '#d98c45',
  },
  {
    id: 'cream',
    name: 'Cream Puff',
    primaryColor: 0xf3d8b1,
    bellyColor: 0xfffaf0,
    earInnerColor: 0xffb3c1,
    accentHex: '#f3d8b1',
  },
  {
    id: 'mocha',
    name: 'Mocha Bear',
    primaryColor: 0x7c5338,
    bellyColor: 0xf5e6d3,
    earInnerColor: 0xf497a9,
    accentHex: '#7c5338',
  },
];
