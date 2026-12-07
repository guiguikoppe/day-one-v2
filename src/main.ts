import './style.css';
import { createGame } from './game/config';
import { settings } from './game/utils/settings';

settings.load();
createGame();
