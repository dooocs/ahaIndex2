import rain from '../assets/lab/S7QGFa7tchE.jpg';
import fire from '../assets/lab/mSX3OyW9Rao.jpg';

// Use the original YouTube maxresdefault.jpg, named after the source video ID.
// Upload the MP4 to the website OSS bucket before adding its path here.
export const tracks = [
  {
    title: '暴雨中使用三室充气帐篷露营',
    author: 'Kirin Camp',
    source: 'https://www.youtube.com/watch?v=S7QGFa7tchE',
    src: '/media/white-noise/kirin-camp-rain-1080p-3b0a67ca.mp4',
    poster: rain,
    duration: '34:10',
    quality: '1080p',
  },
  {
    title: '壁炉之夜，听柴火噼啪作响',
    author: 'Fireplace 4K',
    source: 'https://www.youtube.com/watch?v=mSX3OyW9Rao',
    src: '/media/white-noise/fireplace-30min-1080p60-483cb50e.mp4',
    poster: fire,
    duration: '30:00',
    quality: '1080p60',
  },
];
