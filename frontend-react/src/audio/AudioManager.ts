// Simple AudioManager for Cyber_Hunter
import { Howl } from 'howler';

// Audio assets are optional in this snapshot: if the /audio/*.mp3 files are not
// shipped, playback degrades to a silent no-op instead of logging load errors.
const ignoreLoadError = () => undefined;

const sounds = {
  zap: new Howl({ src: ['/audio/zap.mp3'], volume: 0.5, onloaderror: ignoreLoadError }),
  music: new Howl({ src: ['/audio/open_world_music.mp3'], loop: true, volume: 0.3, onloaderror: ignoreLoadError })
};

export const playSound = (name: keyof typeof sounds) => {
  if (sounds[name]) sounds[name].play();
};

export const playMusic = () => {
  if (!sounds.music.playing()) sounds.music.play();
};

export const stopMusic = () => {
  if (sounds.music.playing()) sounds.music.stop();
};
