import wK from '../assets/pieces/wK.svg';
import wQ from '../assets/pieces/wQ.svg';
import wR from '../assets/pieces/wR.svg';
import wB from '../assets/pieces/wB.svg';
import wN from '../assets/pieces/wN.svg';
import wP from '../assets/pieces/wP.svg';
import bK from '../assets/pieces/bK.svg';
import bQ from '../assets/pieces/bQ.svg';
import bR from '../assets/pieces/bR.svg';
import bB from '../assets/pieces/bB.svg';
import bN from '../assets/pieces/bN.svg';
import bP from '../assets/pieces/bP.svg';
import type { Color, PT } from '../engine/types';

const SRC: Record<string, string> = { wk: wK, wq: wQ, wr: wR, wb: wB, wn: wN, wp: wP, bk: bK, bq: bQ, br: bR, bb: bB, bn: bN, bp: bP };

export const pieceSrc = (color: Color, type: PT): string => SRC[color + type];
