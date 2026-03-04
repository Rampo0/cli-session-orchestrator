import * as pty from 'node-pty';
import { Session as BaseSession } from '../../../shared/types';

export interface Session extends BaseSession {
  pty: pty.IPty;
}
