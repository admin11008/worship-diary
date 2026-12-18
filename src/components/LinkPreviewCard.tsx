import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  fetchLinkPreview,
  getCachedLinkPreview,
  type LinkPreviewData,
} from '../services/driveBridge';

export function LinkPreviewCard({ url }: { url: string }) {
  const [data, setData] = useState<LinkPreviewData | null>(() =>
    getCachedLinkPreview(url)
  );
  const [loading, setLoading] = useState<boolean>(
    () => !getCachedLinkPreview(url)
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (data) return;
    let cancelled = false;
    void fetchLinkPreview(url).then((d) => {
      if (!cancelled) {
        setData(d);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, data]);

  let hostname = url;
  try {
    hostname = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    hostname = url;
  }

  const favicon =
    data?.icon ||
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;

  return (
    <a
      className={`link-preview-card${loading ? ' link-preview-card--loading' : ''}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {data?.image && !imgFailed && (
        <div className="link-preview-media">
          <img
            src={data.image}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            alt=""
          />
        </div>
      )}
      <div className="link-preview-body">
        <div className="link-preview-site">
          <img
            src={favicon}
            className="link-preview-favicon"
            referrerPolicy="no-referrer"
            alt=""
          />
          {data?.siteName || hostname}
        </div>
        <div className="link-preview-title">
          {loading ? 'Loading preview…' : data?.title || hostname}
        </div>
        {data?.description && (
          <div className="link-preview-desc">{data.description}</div>
        )}
        <div className="link-preview-footer">
          <span className="link-preview-url">{hostname}</span>
          <span>
            Open website <ExternalLink size={13} />
          </span>
        </div>
      </div>
    </a>
  );
}
