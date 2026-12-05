import { useEffect, useRef, useState } from 'react';
import type { PublicImage, PublicSiteConfiguration } from './types';

export function ImageWithFallback({
  image,
  label,
  className = '',
}: {
  image: PublicImage | null;
  label: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  return image && !failed ? (
    <img
      className={`public-image ${className}`}
      src={image.src}
      alt={image.alt}
      width="960"
      height="720"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <div className={`media-placeholder ${className}`}>
      <span>{label}</span>
      <p>Imagem institucional em preparação</p>
    </div>
  );
}

export function HeroMedia({
  hero,
  preview,
  symbol,
}: {
  hero: PublicSiteConfiguration['hero'];
  preview: boolean;
  symbol: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [mobile, setMobile] = useState(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches,
  );
  const [posterFailed, setPosterFailed] = useState(false);
  const videoSrc =
    hero.video &&
    (mobile && hero.video.mobileSrc
      ? hero.video.mobileSrc
      : hero.video.desktopSrc);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const size = window.matchMedia('(max-width: 767px)');
    const onMotion = () => setReduced(motion.matches);
    const onSize = () => setMobile(size.matches);
    motion.addEventListener('change', onMotion);
    size.addEventListener('change', onSize);
    return () => {
      motion.removeEventListener('change', onMotion);
      size.removeEventListener('change', onSize);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSrc || failed) return;
    if (reduced) video.pause();
    else void video.play().catch(() => setPlaying(false));
  }, [reduced, videoSrc, failed]);

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setPlaying(false));
    else video.pause();
  }

  return (
    <div className="hero-media">
      {hero.poster && !posterFailed ? (
        <img
          className="hero-poster"
          src={hero.poster.src}
          alt={hero.poster.alt}
          width="1920"
          height="1080"
          fetchPriority="high"
          onError={() => setPosterFailed(true)}
        />
      ) : (
        <div className="hero-placeholder">
          <img src={symbol} alt="" width="280" height="280" />
          <span>
            {preview
              ? 'Um novo olhar para a casa, em breve.'
              : 'Conheça a nossa casa.'}
          </span>
        </div>
      )}
      {videoSrc && !failed && (
        <video
          ref={videoRef}
          src={videoSrc}
          muted
          loop
          playsInline
          preload={reduced ? 'none' : 'metadata'}
          poster={hero.poster?.src}
          aria-label="Visita virtual à instituição, sem áudio"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => {
            setFailed(true);
            setPlaying(false);
          }}
        />
      )}
      <div className="hero-media-caption">
        <span>
          {failed
            ? 'Vídeo indisponível. A apresentação continua abaixo.'
            : videoSrc
              ? 'Conheça a casa em movimento'
              : 'Visita virtual em preparação'}
        </span>
        {videoSrc && !failed && (
          <button type="button" className="media-control" onClick={toggle}>
            {playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
          </button>
        )}
      </div>
    </div>
  );
}
