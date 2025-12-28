import React, { useRef, useState, useEffect } from 'react';
import { Camera, StopCircle, RefreshCw, AlertTriangle } from 'lucide-react';

const CameraCapture = ({ onCapture }) => {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const [stream, setStream] = useState(null);
    const [error, setError] = useState(null);
    const [facingMode, setFacingMode] = useState('user');
    const [isVideoReady, setIsVideoReady] = useState(false);
    const [debugInfo, setDebugInfo] = useState('');

    const log = (msg) => {
        // console.log(msg); // Optional: keep console clean or log
        setDebugInfo(prev => {
            const lines = prev.split('\n').slice(-4); // Keep last 5 lines
            return [...lines, msg].join('\n');
        });
    };

    const startCamera = async () => {
        stopCamera();
        setError(null);
        setIsVideoReady(false);
        setDebugInfo('Starting helper...');

        try {
            const constraints = {
                video: {
                    facingMode: facingMode,
                },
                audio: false,
            };

            log(`Req media: ${facingMode}`);
            const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            log('Stream got. Tracks: ' + mediaStream.getTracks().length);
            setStream(mediaStream);
        } catch (err) {
            log(`Err: ${err.name}`);
            handleCameraError(err);
        }
    };

    // Robust stream assignment & playback
    useEffect(() => {
        if (stream && videoRef.current) {
            log('Assigning stream...');
            videoRef.current.srcObject = stream;

            // Try to play immediately
            videoRef.current.play().then(() => {
                log('Play promise resolved');
            }).catch(e => {
                log('Play err: ' + e.message);
            });
        }
    }, [stream]);

    // Fallback polling to detect video readiness (fixes "Initializing..." sticking)
    useEffect(() => {
        if (!stream || !videoRef.current || isVideoReady) return;

        const interval = setInterval(() => {
            const video = videoRef.current;
            if (video && video.videoWidth > 0 && video.videoHeight > 0) {
                log(`Polled dim: ${video.videoWidth}x${video.videoHeight}`);
                setIsVideoReady(true);
                clearInterval(interval);
            } else {
                // Force play again just in case
                video?.play().catch(() => { });
            }
        }, 500);

        return () => clearInterval(interval);
    }, [stream, isVideoReady]);

    const handleCameraError = (err) => {
        let msg = `Error: ${err.message}`;
        if (window.isSecureContext === false) {
            msg = "Blocked: Use HTTPS or Localhost.";
        } else if (err.name === 'NotAllowedError') {
            msg = "Permission Denied.";
        }
        setError(msg);
    };

    const stopCamera = () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            setStream(null);
            setIsVideoReady(false);
        }
    };

    const switchCamera = () => {
        setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
    };

    const capture = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;

            // Check if video has data
            if (video.videoWidth === 0) {
                log("Cannot capture: 0 dim");
                return;
            }

            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');

            if (facingMode === 'user') {
                ctx.translate(canvas.width, 0);
                ctx.scale(-1, 1);
            }

            ctx.drawImage(video, 0, 0);

            canvas.toBlob((blob) => {
                if (blob) {
                    onCapture(blob);
                    stopCamera();
                }
            }, 'image/jpeg', 0.95);
        }
    };

    useEffect(() => {
        return () => stopCamera();
    }, []);

    useEffect(() => {
        startCamera();
    }, [facingMode]);

    return (
        <div className="w-full max-w-md mx-auto p-4 bg-white rounded-2xl shadow-lg my-4 md:my-8 transition-all">
            {error ? (
                <div className="flex flex-col items-center justify-center p-8 text-center text-red-500 bg-red-50 rounded-xl border border-red-100">
                    <AlertTriangle size={48} className="mb-4 text-red-500" />
                    <p className="mb-6 font-medium text-sm text-gray-700">{error}</p>
                    <button
                        onClick={startCamera}
                        className="px-6 py-2 bg-primary text-white rounded-full font-semibold hover:bg-opacity-90 active:scale-95 transition-transform shadow-md"
                    >
                        Retry Camera
                    </button>
                    {/* Escape hatch in case error is false positive */}
                    <button
                        onClick={() => { setError(null); startCamera(); }}
                        className="mt-4 text-xs text-gray-400 underline"
                    >
                        Try Force Reset
                    </button>
                </div>
            ) : !stream ? (
                <div className="flex flex-col items-center justify-center aspect-[3/4] md:aspect-video bg-gray-100 rounded-xl border-2 border-dashed border-gray-200">
                    <Camera size={48} className="text-gray-300 mb-4 animate-bounce" />
                    <p className="text-gray-500 font-medium animate-pulse">Requesting Camera...</p>
                    <pre className="text-[10px] text-gray-400 mt-4 px-2 text-center">{debugInfo}</pre>
                </div>
            ) : (
                <div className="relative w-full overflow-hidden rounded-xl shadow-md bg-gray-900 group">
                    <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        onClick={() => log('Clicked video')} /* Interaction sometimes helps audio/video */
                        onLoadedMetadata={() => { log('Meta loaded'); setIsVideoReady(true); }}
                        onCanPlay={() => { log('Can play'); setIsVideoReady(true); }}
                        className={`w-full h-auto max-h-[60vh] md:max-h-[500px] object-contain mx-auto ${facingMode === 'user' ? 'transform scale-x-[-1]' : ''}`}
                    />

                    {/* Only show loader if we REALLY rely on it, but let video show through if opacity allows */}
                    {!isVideoReady && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-white bg-black/60 z-20 pointer-events-none">
                            <RefreshCw size={32} className="animate-spin mb-2" />
                            <p className="font-medium text-sm">Initializing...</p>
                            <pre className="text-[10px] text-gray-300 mt-2">{debugInfo}</pre>
                        </div>
                    )}

                    <canvas ref={canvasRef} style={{ display: 'none' }} />

                    <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent flex justify-center items-center gap-8 z-30">
                        <button
                            onClick={switchCamera}
                            className="p-3 bg-white/20 backdrop-blur-md text-white rounded-full hover:bg-white/30 transition-all active:scale-95 border border-white/10"
                        >
                            <RefreshCw size={22} />
                        </button>

                        <button
                            onClick={capture}
                            /* Remove disabled check to allow forced capture if user sees video but logic thinks not ready */
                            className={`flex items-center justify-center w-16 h-16 bg-white rounded-full border-4 border-gray-200/50 shadow-xl active:scale-90 transition-all`}
                        >
                            <div className="w-12 h-12 bg-primary rounded-full ring-2 ring-white ring-offset-2"></div>
                        </button>

                        <button
                            onClick={stopCamera}
                            className="p-3 bg-red-500/80 backdrop-blur-md text-white rounded-full hover:bg-red-600 transition-colors active:scale-95 border border-white/10"
                        >
                            <StopCircle size={22} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CameraCapture;
