import React, { useState, useEffect, useRef } from 'react';
import ImageArranger from '.././components/dtf/ImageArranger';
import ProceedToCheckout from '.././components/dtf/ptc';
import UploadButton from '../components/dtf/UploadButton';
import ArrangeButton from '../components/dtf/ArrangeButton';
import ClockIcon from '@mui/icons-material/AccessTime';
import { v4 as uuidv4 } from 'uuid';
import { auth } from '../firebase';
import { getStorage, ref, listAll, getDownloadURL } from "firebase/storage";
import RecentlyUploaded from '../components/dtf/RecentlyUploaded';
import Button from '@mui/material/Button';
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

// Native IndexedDB helpers for session persistence
function getDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dtfSessionDb', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('sessions')) {
        db.createObjectStore('sessions');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveSessionData(sid, partialData) {
  const db = await getDb();
  const tx = db.transaction('sessions', 'readwrite');
  const store = tx.objectStore('sessions');
  const existing = (await new Promise((res, rej) => {
    const r = store.get(sid);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  })) || {};
  const merged = { ...existing, ...partialData };
  await new Promise((res, rej) => {
    const w = store.put(merged, sid);
    w.onsuccess = () => res();
    w.onerror = () => rej(w.error);
  });
}

async function loadSessionData(sid) {
  const db = await getDb();
  const store = db.transaction('sessions', 'readonly').objectStore('sessions');
  return (await new Promise((res, rej) => {
    const r = store.get(sid);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  })) || {};
}



// Replace with your actual video file path
const SHEET_TUTORIAL_VIDEO = "/videos/tutorial.mp4";

function VideoWithPlayOverlay() {
  const videoRef = React.useRef(null);
  const [playing, setPlaying] = React.useState(false);

  const handlePlay = () => {
    setPlaying(true);
    videoRef.current && videoRef.current.play();
  };

  const handlePause = () => setPlaying(false);

  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <video
        ref={videoRef}
        width="100%"
        height="100%"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          borderRadius: 4,
        }}
        src={SHEET_TUTORIAL_VIDEO}
        onPause={handlePause}
        onEnded={handlePause}
        controls={playing}
        poster="/videos/sheet-builder-tutorial-thumb.jpg" // Optionally add a thumbnail image
      />
      {!playing && (
        <div
          onClick={handlePlay}
          style={{
            position: 'absolute',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(255,255,255,1)',
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            cursor: 'pointer',
            borderRadius: 4,
            transition: 'background 0.2s'
          }}
        >
          <span style={{ fontSize: '2.8rem', color: '#94C940', borderRadius: '50%', backgroundColor: 'transparent',  padding: '0.4em 0.55em' }}>
            ▶
          </span>
        </div>
      )}
    </div>
  );
}

function App() {
  const [images, setImages] = useState([]);
  const [previewImages, setPreviewImages] = useState([]);
  const [orderDetails, setOrderDetails] = useState([]);
  const [totalImages, setTotalImages] = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [squareInches, setSquareInches] = useState(0);
  const [pictures, setPictures] = useState([]);
  const [recentImages, setRecentImages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showRecentDialog, setShowRecentDialog] = useState(false);
  const arrangerRef = useRef();
    const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));


  const [sessionId, setSessionId] = useState(null);

  const loadRecentImages = async (uid) => {
    const storage = getStorage();
    const userRef = ref(storage, `pictures/${uid}`);
    try {
      const result = await listAll(userRef);
      const entries = await Promise.all(result.items.map(async (item) => {
        const url = await getDownloadURL(item);
        return { url, name: item.name };
      }));
      setRecentImages(entries);
    } catch (error) {
      console.error("Failed to load recent images:", error);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let sid = params.get('sessionId');
    if (!sid) {
      sid = uuidv4();
      params.set('sessionId', sid);
      const newUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', newUrl);
    }
    setSessionId(sid);

    (async () => {
      const data = await loadSessionData(sid);
      if (data.images) setImages(data.images);
    })();
  }, []);

  return (
    <>
      {isMobile ? (
                <div style={{
          padding: 20, maxWidth: "65rem",
          margin: '0 auto',
          alignItems: 'center',
          minHeight: "100vh",
          overflowY: "auto",
          justifyContent: 'center',
        }}>
          {images.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '2rem', flex: 1 }}>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <h1>FILE MANAGER</h1>
                <UploadButton
                  onUpload={(newImages) => {
                    newImages.forEach(img => {
                      console.log('Uploaded image URL:', img.url || img.previewUrl || img.src);
                    });
                    setImages(prev => {
                      const updated = [...prev, ...newImages];
                      const serializableImages = updated.map(img => ({
                        name: img.name || img.fileName || img.file?.name,
                        widthIn: img.widthIn,
                        heightIn: img.heightIn,
                        quantity: img.quantity || 1,
                        src: img.url || img.previewUrl || img.src,
                        lockAspectRatio: true
                      }));
                      saveSessionData(sessionId, { images: serializableImages });
                      return updated;
                    });
                  }}
                />
                <Button variant="contained" startIcon={<ClockIcon />} sx={{
                  mb: 1,
                  backgroundColor: '#94C940',
                  color: 'white',
                  borderRadius: '8px',
                  px: 3,
                  py: 0,
                  fontWeight: '1000',
                  fontFamily: 'Anek Latin',
                  fontSize: '1.4rem',
                  textTransform: 'uppercase',
                  '&:hover': {
                    backgroundColor: '#94C940',
                  }
                }} onClick={() => setShowRecentDialog(true)} style={{ marginTop: '1rem' }}>
                  Recent
                </Button>
              </div>
              <div style={{
                width: '300px',
                backgroundColor: '#eaf3d4',
                padding: '1.5rem',
                fontFamily: 'Anek Latin',
                fontSize: '0.9rem',
                color: '#333',
                lineHeight: '1.5'
              }}>
                <h3 style={{ fontWeight: 'bold' }}>ART SPECIFICATIONS</h3>
                <p style={{ textAlign: 'left' }}>In order to ensure the highest quality print for transfers, please be sure to upload files meeting these requirements:</p>
                <ul style={{ textAlign: 'left', listStyleType: 'square', paddingLeft: '1.5rem' }}>
                  <li>
                    Acceptable File Types:
                    <ul style={{ listStyleType: 'square', paddingLeft: '1.5rem' }}>
                      <li>
                        <strong style={{ color: '#5A6872' }}>.png files</strong> with a <strong style={{ color: '#5A6872' }}>transparent background</strong>
                      </li>
                    </ul>
                  </li>
                  <li>
                    Recommended Image Resolution: <br />
                    <ul style={{ listStyleType: 'square', paddingLeft: '1.5rem' }}>
                      <li>
                        <strong style={{ color: '#5A6872' }}>300 dpi</strong>. Any lower can result in a pixelated/fuzzy print quality.
                      </li>
                      <li>Note: most web files are a standard 72 dpi, which is far too low for print.</li>
                    </ul>
                  </li>
                </ul>
                <p style={{ fontSize: '0.9rem', color: '#888' }}>
                  Have a .jpg file? Need a background removed?<br />
                  Visit our <a href="/art-services" style={{ color: '#5A6872' }}>Art Services</a> page.
                </p>
                <h4 style={{ marginTop: '1.5rem' }}>SHEET BUILDER TUTORIAL</h4>
                <div style={{ width: '100%', paddingTop: '56.25%', position: 'relative', border: '2px solid #333' }}>
                  <VideoWithPlayOverlay />
                </div>
              </div>
            </div>
          ) : (
            <div id="ImageSheetSection">
              
              <ImageArranger
                ref={arrangerRef}
                images={images}
                setImages={setImages}
                onPreviewGenerated={({ previewImages, totalImages, totalCanvasArea, costPerInch, totalCost, pictures }) => {
                  console.log('onPreviewGenerated received pictures:', pictures);
                  setPreviewImages(previewImages);
                  setTotalImages(totalImages);
                  setSquareInches(totalCanvasArea);
                  setTotalCost(totalCost);
                  setPictures(pictures);
                }}
              />
              {previewImages.length > 0 && (
                <>
                  <ProceedToCheckout
                    images={images}
                    previewImages={previewImages}
                    totalCanvasArea={squareInches}
                    totalCost={totalCost}
                    totalImages={totalImages}
                    pictures={pictures}
                  />
                </>
              )}
            </div>
          )}
          <RecentlyUploaded
            open={showRecentDialog}
            onClose={() => setShowRecentDialog(false)}
            onSelect={(imgData) => setImages(prev => [...prev, imgData])}
          />
        </div>
      ) : (
        <div style={{
          padding: 20, maxWidth: "65rem",
          margin: '0 auto',
          alignItems: 'center',
          minHeight: "100vh",
          overflowY: "auto",
          justifyContent: 'center',
        }}>
          {images.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '2rem', flex: 1 }}>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <h1>FILE MANAGER</h1>
                <UploadButton
                  onUpload={(newImages) => {
                    newImages.forEach(img => {
                      console.log('Uploaded image URL:', img.url || img.previewUrl || img.src);
                    });
                    setImages(prev => {
                      const updated = [...prev, ...newImages];
                      const serializableImages = updated.map(img => ({
                        name: img.name || img.fileName || img.file?.name,
                        widthIn: img.widthIn,
                        heightIn: img.heightIn,
                        quantity: img.quantity || 1,
                        src: img.url || img.previewUrl || img.src,
                                lockAspectRatio: true
                      }));
                      saveSessionData(sessionId, { images: serializableImages });
                      return updated;
                    });
                  }}
                />
                <Button variant="contained" startIcon={<ClockIcon />} sx={{
                  mb: 1,
                  backgroundColor: '#94C940',
                  color: 'white',
                  borderRadius: '8px',
                  px: 3,
                  py: 0,
                  fontWeight: '1000',
                  fontFamily: 'Anek Latin',
                  fontSize: '1.4rem',
                  textTransform: 'uppercase',
                  '&:hover': {
                    backgroundColor: '#94C940',
                  }
                }} onClick={() => setShowRecentDialog(true)} style={{ marginTop: '1rem' }}>
                  Recent
                </Button>
              </div>
              <div style={{
                width: '300px',
                backgroundColor: '#eaf3d4',
                padding: '1.5rem',
                fontFamily: 'Anek Latin',
                fontSize: '0.9rem',
                color: '#333',
                lineHeight: '1.5'
              }}>
                <h3 style={{ fontWeight: 'bold' }}>ART SPECIFICATIONS</h3>
                <p style={{ textAlign: 'left' }}>In order to ensure the highest quality print for transfers, please be sure to upload files meeting these requirements:</p>
                <ul style={{ textAlign: 'left', listStyleType: 'square', paddingLeft: '1.5rem' }}>
                  <li>
                    Acceptable File Types:
                    <ul style={{ listStyleType: 'square', paddingLeft: '1.5rem' }}>
                      <li>
                        <strong style={{ color: '#5A6872' }}>.png files</strong> with a <strong style={{ color: '#5A6872' }}>transparent background</strong>
                      </li>
                    </ul>
                  </li>
                  <li>
                    Recommended Image Resolution: <br />
                    <ul style={{ listStyleType: 'square', paddingLeft: '1.5rem' }}>
                      <li>
                        <strong style={{ color: '#5A6872' }}>300 dpi</strong>. Any lower can result in a pixelated/fuzzy print quality.
                      </li>
                      <li>Note: most web files are a standard 72 dpi, which is far too low for print.</li>
                    </ul>
                  </li>
                </ul>
                <p style={{ fontSize: '0.9rem', color: '#888' }}>
                  Have a .jpg file? Need a background removed?<br />
                  Visit our <a href="/art-services" style={{ color: '#5A6872' }}>Art Services</a> page.
                </p>
                <h4 style={{ marginTop: '1.5rem' }}>SHEET BUILDER TUTORIAL</h4>
                <div style={{ width: '100%', paddingTop: '56.25%', position: 'relative', border: '2px solid #333' }}>
                  <VideoWithPlayOverlay />
                </div>
              </div>
            </div>
          ) : (
            <div id="ImageSheetSection">
              <ImageArranger
                ref={arrangerRef}
                images={images}
                setImages={setImages}
                onPreviewGenerated={({ previewImages, totalImages, totalCanvasArea, costPerInch, totalCost, pictures }) => {
                  console.log('onPreviewGenerated received pictures:', pictures);
                  setPreviewImages(previewImages);
                  setTotalImages(totalImages);
                  setSquareInches(totalCanvasArea);
                  setTotalCost(totalCost);
                  setPictures(pictures);
                }}
              />
              {previewImages.length > 0 && (
                <>
                  <ProceedToCheckout
                    images={images}
                    previewImages={previewImages}
                    totalCanvasArea={squareInches}
                    totalCost={totalCost}
                    totalImages={totalImages}
                    pictures={pictures}
                  />
                </>
              )}
            </div>
          )}
          <RecentlyUploaded
            open={showRecentDialog}
            onClose={() => setShowRecentDialog(false)}
            onSelect={(imgData) => setImages(prev => [...prev, imgData])}
          />
        </div>
      )}
    </>
  );
}

export default App;