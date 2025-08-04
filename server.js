const express = require('express');
const cors = require('cors');
const ytdl = require('@distube/ytdl-core');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const validator = require('validator');
const ffmpeg = require('fluent-ffmpeg');
const { PassThrough } = require('stream');

// Configure ytdl-core with better options
const ytdlOptions = {
    quality: 'highestvideo',
    filter: 'videoandaudio',
    requestOptions: {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
    }
};

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet({
    contentSecurityPolicy: false // Disable CSP for development
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: {
        error: 'Too many requests from this IP, please try again later.'
    }
});

app.use('/api/', limiter);

// CORS configuration
app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true
}));

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files
app.use(express.static(path.join(__dirname)));

// Utility functions
function sanitizeInput(input) {
    if (typeof input !== 'string') return '';
    // For URLs, we only need to trim whitespace, not escape HTML entities
    return input.trim();
}

function isValidYouTubeUrl(url) {
    // Simple and comprehensive YouTube URL validation
    const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    return youtubeRegex.test(url);
}

function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

function formatViews(views) {
    if (views >= 1000000000) {
        return (views / 1000000000).toFixed(1) + 'B';
    }
    if (views >= 1000000) {
        return (views / 1000000).toFixed(1) + 'M';
    }
    if (views >= 1000) {
        return (views / 1000).toFixed(1) + 'K';
    }
    return views.toString();
}

// API Routes

// Validate YouTube URL and get video info
app.post('/api/validate', async (req, res) => {
    try {
        const { url } = req.body;
        
        if (!url) {
            return res.status(400).json({ error: 'URL is required' });
        }
        
        const sanitizedUrl = sanitizeInput(url);
        
        if (!isValidYouTubeUrl(sanitizedUrl)) {
            return res.status(400).json({ 
                error: 'Invalid YouTube URL. Please use a valid YouTube URL format (e.g., https://www.youtube.com/watch?v=VIDEO_ID or https://youtu.be/VIDEO_ID)' 
            });
        }
        
        // Check if video is available
        const isValid = await ytdl.validateURL(sanitizedUrl);
        if (!isValid) {
            return res.status(400).json({ error: 'Video not found or unavailable' });
        }
        
        // Get video info with enhanced options
        const info = await ytdl.getInfo(sanitizedUrl, {
            ...ytdlOptions,
            quality: 'highest'
        });
        const videoDetails = info.videoDetails;
        
        // Check if video is private or restricted
        if (videoDetails.isPrivate) {
            return res.status(400).json({ error: 'This video is private' });
        }
        
        if (videoDetails.isLiveContent) {
            return res.status(400).json({ error: 'Live streams are not supported' });
        }
        
        // Get available formats
        const formats = ytdl.filterFormats(info.formats, 'audioandvideo');
        const audioFormats = ytdl.filterFormats(info.formats, 'audioonly');
        const videoOnlyFormats = ytdl.filterFormats(info.formats, 'videoonly');
        
        // Get all video formats (including video-only)
        const allVideoFormats = [...formats, ...videoOnlyFormats];
        
        // Debug: Log all available formats
        console.log('Total formats found:', info.formats.length);
        console.log('Formats with audio and video:', formats.length);
        console.log('Video-only formats:', videoOnlyFormats.length);
        console.log('Audio-only formats:', audioFormats.length);
        
        // Debug: Log sample formats
        console.log('Sample formats:', allVideoFormats.slice(0, 5).map(f => ({ 
            qualityLabel: f.qualityLabel, 
            hasVideo: f.hasVideo, 
            hasAudio: f.hasAudio,
            container: f.container,
            height: f.height
        })));
        
        // Get all available video qualities (including video-only)
        const allVideoQualities = [...new Set(allVideoFormats
            .filter(f => f.qualityLabel && f.hasVideo)
            .map(f => f.qualityLabel)
            .sort((a, b) => {
                const aHeight = parseInt(a.replace('p', ''));
                const bHeight = parseInt(b.replace('p', ''));
                return bHeight - aHeight; // Sort from highest to lowest
            })
        )];
        
        console.log('All video qualities found:', allVideoQualities);
        
        // Separate qualities with audio for better user experience
        const qualitiesWithAudio = [...new Set(formats
            .filter(f => f.qualityLabel && f.hasVideo && f.hasAudio)
            .map(f => f.qualityLabel)
        )];
        
        const availableQualities = allVideoQualities;
        
        // Add note about quality limitations
        const hasHighQuality = availableQualities.some(q => parseInt(q.replace('p', '')) >= 720);
        const highQualitiesWithAudio = qualitiesWithAudio.filter(q => parseInt(q.replace('p', '')) >= 720);
        
        let qualityNote = null;
        if (hasHighQuality && highQualitiesWithAudio.length === 0) {
            qualityNote = `Higher qualities (${availableQualities.filter(q => parseInt(q.replace('p', '')) >= 720).join(', ')}) are available but require separate video/audio streams. Qualities with audio: ${qualitiesWithAudio.join(', ') || 'None'}.`;
        } else if (qualitiesWithAudio.length < availableQualities.length) {
            const videoOnlyQualities = availableQualities.filter(q => !qualitiesWithAudio.includes(q));
            if (videoOnlyQualities.length > 0) {
                qualityNote = `Some qualities (${videoOnlyQualities.join(', ')}) are video-only. Qualities with audio: ${qualitiesWithAudio.join(', ')}.`;
            }
        }
        const availableAudioQualities = [...new Set(audioFormats.map(f => f.audioBitrate).filter(Boolean))];
        
        const videoData = {
            title: videoDetails.title,
            duration: formatDuration(videoDetails.lengthSeconds),
            views: formatViews(videoDetails.viewCount),
            author: videoDetails.author.name,
            thumbnail: videoDetails.thumbnails[videoDetails.thumbnails.length - 1].url,
            uploadDate: videoDetails.uploadDate,
            description: videoDetails.description?.substring(0, 200) + '...',
            availableQualities,
            availableAudioQualities: availableAudioQualities.map(bitrate => `${bitrate}kbps`)
        };
        
        if (qualityNote) {
            videoData.qualityNote = qualityNote;
        }
        
        res.json(videoData);
        
    } catch (error) {
        console.error('Validation error:', error);
        
        if (error.message.includes('Video unavailable')) {
            return res.status(400).json({ error: 'Video is unavailable or has been removed' });
        }
        
        if (error.message.includes('Private video')) {
            return res.status(400).json({ error: 'This video is private' });
        }
        
        if (error.message.includes('Could not extract functions')) {
            return res.status(503).json({ 
                error: 'YouTube service temporarily unavailable. This is usually due to YouTube updates. Please try again later or use a different video.' 
            });
        }
        
        res.status(500).json({ error: 'Failed to fetch video information. Please try again later.' });
    }
});

// Download video
app.post('/api/download', async (req, res) => {
    try {
        const { url, format, quality } = req.body;
        
        if (!url || !format || !quality) {
            return res.status(400).json({ error: 'URL, format, and quality are required' });
        }
        
        const sanitizedUrl = sanitizeInput(url);
        
        if (!isValidYouTubeUrl(sanitizedUrl)) {
            return res.status(400).json({ error: 'Invalid YouTube URL' });
        }
        
        // Validate format
        if (!['mp4', 'mp3', 'webm', 'm4a'].includes(format)) {
            return res.status(400).json({ error: 'Invalid format' });
        }
        
        const info = await ytdl.getInfo(sanitizedUrl);
        const videoDetails = info.videoDetails;
        
        let downloadOptions = {};
        let contentType = 'video/mp4';
        let fileExtension = format;
        
        if (format === 'mp4') {
            // Video download - improved quality selection
            const videoFormats = ytdl.filterFormats(info.formats, 'audioandvideo');
            const videoOnlyFormats = ytdl.filterFormats(info.formats, 'videoonly');
            const allVideoFormats = [...videoFormats, ...videoOnlyFormats];
            
            // Prioritize exact quality match regardless of audio availability
            // First try to find exact quality match in combined formats (with audio)
            let selectedFormat = videoFormats.find(f => f.qualityLabel === quality);
            
            // If not found in combined formats, try exact match in video-only formats
            if (!selectedFormat) {
                selectedFormat = videoOnlyFormats.find(f => f.qualityLabel === quality);
            }
            
            // If exact match not found anywhere, try partial match in combined formats
            if (!selectedFormat) {
                const qualityNumber = quality.replace('p', '');
                selectedFormat = videoFormats.find(f => 
                    f.qualityLabel && f.qualityLabel.includes(qualityNumber)
                );
            }
            
            // If still no partial match in combined formats, try partial match in video-only
            if (!selectedFormat) {
                const qualityNumber = quality.replace('p', '');
                selectedFormat = videoOnlyFormats.find(f => 
                    f.qualityLabel && f.qualityLabel.includes(qualityNumber)
                );
            }
            
            // If still no match, find closest lower quality with audio
            if (!selectedFormat) {
                const requestedHeight = parseInt(quality.replace('p', ''));
                const availableFormats = videoFormats
                    .filter(f => f.height && f.height <= requestedHeight)
                    .sort((a, b) => b.height - a.height);
                selectedFormat = availableFormats[0];
            }
            
            // If no suitable format with audio found, find closest video-only format
            if (!selectedFormat) {
                const requestedHeight = parseInt(quality.replace('p', ''));
                const availableVideoOnly = videoOnlyFormats
                    .filter(f => f.height && f.height <= requestedHeight)
                    .sort((a, b) => b.height - a.height);
                selectedFormat = availableVideoOnly[0];
            }
            
            // Last resort: use highest available format
            if (!selectedFormat) {
                selectedFormat = videoFormats.sort((a, b) => (b.height || 0) - (a.height || 0))[0] ||
                               videoOnlyFormats.sort((a, b) => (b.height || 0) - (a.height || 0))[0];
            }
            
            if (!selectedFormat) {
                return res.status(400).json({ 
                    error: `Requested quality '${quality}' is not available for this video` 
                });
            }
            
            // Check if we got the exact quality requested
            const exactMatch = selectedFormat.qualityLabel === quality;
            const hasAudio = selectedFormat.hasAudio;
            
            // If we selected a video-only format, try to find the exact quality in video-only formats
            if (!hasAudio) {
                // Look for exact quality match in video-only formats
                const videoOnlyMatch = videoOnlyFormats.find(f => f.qualityLabel === quality);
                if (videoOnlyMatch) {
                    selectedFormat = videoOnlyMatch;
                    console.log(`Using video-only format for ${quality} - audio will be missing`);
                } else {
                    // If exact match not found, find closest video-only format
                    const requestedHeight = parseInt(quality.replace('p', ''));
                    const availableVideoOnly = videoOnlyFormats
                        .filter(f => f.height && f.height <= requestedHeight)
                        .sort((a, b) => b.height - a.height);
                    if (availableVideoOnly.length > 0) {
                        selectedFormat = availableVideoOnly[0];
                        console.log(`Using closest video-only format: ${selectedFormat.qualityLabel || selectedFormat.height + 'p'} for requested ${quality}`);
                    }
                }
            }
            
            downloadOptions = {
                format: selectedFormat
            };
            contentType = 'video/mp4';
            
            // Log what we're actually downloading
            if (!exactMatch) {
                console.log(`Note: Requested ${quality} not available with audio. Using ${selectedFormat.qualityLabel} instead.`);
            }
            console.log(`Selected format: ${selectedFormat.qualityLabel || selectedFormat.height + 'p'} (hasAudio: ${hasAudio}) for requested quality: ${quality}`);
        } else if (format === 'mp3') {
            // Audio download
            downloadOptions = {
                quality: 'highestaudio',
                filter: 'audioonly'
            };
            contentType = 'audio/mpeg';
            fileExtension = 'mp3';
        } else if (format === 'webm') {
            downloadOptions = {
                quality: 'highest',
                filter: 'audioandvideo'
            };
            contentType = 'video/webm';
        } else if (format === 'm4a') {
            downloadOptions = {
                quality: 'highestaudio',
                filter: 'audioonly'
            };
            contentType = 'audio/mp4';
        }
        
        // Set response headers
        const filename = `${videoDetails.title.replace(/[^a-zA-Z0-9]/g, '_')}.${fileExtension}`;
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', contentType);
        
        // Stream the video
        const stream = ytdl(sanitizedUrl, downloadOptions);
        
        stream.on('error', (error) => {
            console.error('Stream error:', error);
            if (!res.headersSent) {
                res.status(500).json({ error: 'Download failed' });
            }
        });
        
        stream.on('progress', (chunkLength, downloaded, total) => {
            const percent = downloaded / total;
            // You can implement progress tracking here if needed
        });
        
        stream.pipe(res);
        
    } catch (error) {
        console.error('Download error:', error);
        
        if (!res.headersSent) {
            if (error.message.includes('Video unavailable')) {
                return res.status(400).json({ error: 'Video is unavailable' });
            }
            
            if (error.message.includes('format')) {
                return res.status(400).json({ error: 'Requested format not available' });
            }
            
            res.status(500).json({ error: 'Download failed. Please try again.' });
        }
    }
});

// Combined video/audio download endpoint
app.post('/api/download-combined', async (req, res) => {
    try {
        const { url, quality } = req.body;
        
        if (!url || !quality) {
            return res.status(400).json({ error: 'URL and quality are required' });
        }
        
        const sanitizedUrl = sanitizeInput(url);
        
        if (!isValidYouTubeUrl(sanitizedUrl)) {
            return res.status(400).json({ error: 'Invalid YouTube URL' });
        }
        
        console.log(`Starting optimized combined download for ${quality} quality`);
        
        // Get video info
        const info = await ytdl.getInfo(sanitizedUrl, ytdlOptions);
        const videoDetails = info.videoDetails;
        
        // Get formats
        const combinedFormats = ytdl.filterFormats(info.formats, 'audioandvideo');
        const videoOnlyFormats = ytdl.filterFormats(info.formats, 'videoonly');
        const audioFormats = ytdl.filterFormats(info.formats, 'audioonly');
        
        // Find best video format for requested quality
        // First try combined formats (with audio) for better compatibility
        let videoFormat = combinedFormats.find(f => f.qualityLabel === quality);
        let needsSeparateAudio = false;
        
        // If exact match not found, try without frame rate suffix (e.g., 1080p instead of 1080p60)
        if (!videoFormat) {
            const baseQuality = quality.replace(/\d+$/, ''); // Remove frame rate suffix
            videoFormat = combinedFormats.find(f => f.qualityLabel === baseQuality);
        }
        
        if (!videoFormat) {
            // Try video-only formats with exact match
            videoFormat = videoOnlyFormats.find(f => f.qualityLabel === quality);
            needsSeparateAudio = true;
        }
        
        if (!videoFormat) {
            // Try video-only formats without frame rate suffix
            const baseQuality = quality.replace(/\d+$/, ''); // Remove frame rate suffix
            videoFormat = videoOnlyFormats.find(f => f.qualityLabel === baseQuality);
            needsSeparateAudio = true;
        }
        
        if (!videoFormat) {
            // Find closest quality in combined formats first
            const requestedHeight = parseInt(quality.replace('p', ''));
            const availableCombined = combinedFormats
                .filter(f => f.height && f.height <= requestedHeight)
                .sort((a, b) => b.height - a.height);
            
            if (availableCombined.length > 0) {
                videoFormat = availableCombined[0];
                needsSeparateAudio = false;
            } else {
                // Fallback to video-only formats
                const availableVideo = videoOnlyFormats
                    .filter(f => f.height && f.height <= requestedHeight)
                    .sort((a, b) => b.height - a.height);
                videoFormat = availableVideo[0];
                needsSeparateAudio = true;
            }
        }
        
        let audioFormat = null;
        
        // Only get separate audio if we need it (video-only format)
        if (needsSeparateAudio) {
            // Find best audio format (prefer AAC for faster processing)
            audioFormat = audioFormats
                .filter(f => f.audioBitrate)
                .sort((a, b) => {
                    // Prefer AAC codec for faster processing
                    if (a.audioCodec && a.audioCodec.includes('aac') && !b.audioCodec?.includes('aac')) return -1;
                    if (b.audioCodec && b.audioCodec.includes('aac') && !a.audioCodec?.includes('aac')) return 1;
                    return b.audioBitrate - a.audioBitrate;
                })[0];
        }
        
        if (!videoFormat || (needsSeparateAudio && !audioFormat)) {
            return res.status(400).json({ error: 'Required video or audio format not available' });
        }
        
        if (needsSeparateAudio) {
            console.log(`Using video format: ${videoFormat.qualityLabel || videoFormat.height + 'p'}, audio: ${audioFormat.audioBitrate}kbps (${audioFormat.audioCodec || 'unknown'})`);
        } else {
            console.log(`Using combined format: ${videoFormat.qualityLabel || videoFormat.height + 'p'} (includes audio)`);
        }
        
        // Set response headers
        const filename = `${videoDetails.title.replace(/[^a-zA-Z0-9]/g, '_')}_${quality}_combined.mp4`;
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Cache-Control', 'no-cache');
        
        // Handle combined format (already has audio) vs separate video/audio
        if (!needsSeparateAudio) {
            // Direct stream for combined format
            const combinedStream = ytdl(sanitizedUrl, { 
                format: videoFormat,
                highWaterMark: 1024 * 1024 * 2 // 2MB buffer for faster streaming
            });
            
            combinedStream.pipe(res);
            
            combinedStream.on('error', (err) => {
                console.error('Combined stream error:', err);
                if (!res.headersSent) {
                    res.status(500).json({ error: 'Download failed: ' + err.message });
                }
            });
            
            return;
        }
        
        // Create streams with optimized options for separate video/audio
        const videoStream = ytdl(sanitizedUrl, { 
            format: videoFormat,
            highWaterMark: 1024 * 1024 * 2 // 2MB buffer for faster streaming
        });
        const audioStream = ytdl(sanitizedUrl, { 
            format: audioFormat,
            highWaterMark: 1024 * 1024 * 1 // 1MB buffer for audio
        });
        
        const { spawn } = require('child_process');
        
        // Create temporary files for video and audio
        const tempVideoPath = path.join(__dirname, `temp_video_${Date.now()}.${videoFormat.container}`);
        const tempAudioPath = path.join(__dirname, `temp_audio_${Date.now()}.${audioFormat.container}`);
        
        const videoWriteStream = fs.createWriteStream(tempVideoPath);
        const audioWriteStream = fs.createWriteStream(tempAudioPath);
        
        let videoDownloaded = false;
        let audioDownloaded = false;
        let mergeStarted = false;
        
        const startMerge = () => {
            if (videoDownloaded && audioDownloaded && !mergeStarted) {
                mergeStarted = true;
                console.log('Starting optimized FFmpeg merge...');
                
                // Create temporary output file
                const tempOutputPath = path.join(__dirname, `temp_output_${Date.now()}.mp4`);
                
                // Use optimized FFmpeg settings for faster processing
                const mergeProcess = spawn('ffmpeg', [
                    '-i', tempVideoPath,
                    '-i', tempAudioPath,
                    '-c:v', 'copy',  // Copy video without re-encoding
                    '-c:a', 'aac',   // Convert audio to AAC for compatibility
                    '-b:a', '128k',  // Set audio bitrate
                    '-movflags', '+faststart',  // Optimize for streaming
                    '-f', 'mp4',
                    '-y',  // Overwrite output files
                    tempOutputPath
                ], {
                    stdio: ['ignore', 'pipe', 'pipe']
                });
                
                // Log FFmpeg stderr for debugging
                mergeProcess.stderr.on('data', (data) => {
                    const output = data.toString();
                    if (output.includes('error') || output.includes('Error') || output.includes('failed')) {
                        console.error('FFmpeg stderr:', output);
                    }
                });
                
                mergeProcess.on('close', (code) => {
                    console.log(`FFmpeg merge process exited with code ${code}`);
                    
                    if (code === 0) {
                        // Stream the merged file to response
                        const outputStream = fs.createReadStream(tempOutputPath);
                        outputStream.pipe(res);
                        
                        outputStream.on('end', () => {
                            // Clean up all temporary files
                            fs.unlink(tempVideoPath, () => {});
                            fs.unlink(tempAudioPath, () => {});
                            fs.unlink(tempOutputPath, () => {});
                            console.log('Merge completed successfully');
                        });
                        
                        outputStream.on('error', (err) => {
                            console.error('Output stream error:', err);
                            fs.unlink(tempVideoPath, () => {});
                            fs.unlink(tempAudioPath, () => {});
                            fs.unlink(tempOutputPath, () => {});
                            if (!res.headersSent) {
                                res.status(500).json({ error: 'Stream failed' });
                            }
                        });
                    } else {
                        // Clean up temporary files on failure
                        fs.unlink(tempVideoPath, () => {});
                        fs.unlink(tempAudioPath, () => {});
                        fs.unlink(tempOutputPath, () => {});
                        if (!res.headersSent) {
                            res.status(500).json({ error: 'Merge failed' });
                        }
                    }
                });
                
                mergeProcess.on('error', (error) => {
                    console.error('FFmpeg merge error:', error);
                    fs.unlink(tempVideoPath, () => {});
                    fs.unlink(tempAudioPath, () => {});
                    fs.unlink(tempOutputPath, () => {});
                    if (!res.headersSent) {
                        res.status(500).json({ error: 'Merge failed' });
                    }
                });
            }
        };
        
        // Download video to temporary file
        videoStream.pipe(videoWriteStream);
        videoWriteStream.on('finish', () => {
            console.log('Video download completed');
            videoDownloaded = true;
            startMerge();
        });
        
        // Download audio to temporary file
        audioStream.pipe(audioWriteStream);
        audioWriteStream.on('finish', () => {
            console.log('Audio download completed');
            audioDownloaded = true;
            startMerge();
        });
        
        // Handle stream errors
        videoStream.on('error', (err) => {
            console.error('Video stream error:', err);
            fs.unlink(tempVideoPath, () => {});
            fs.unlink(tempAudioPath, () => {});
            if (!res.headersSent) {
                res.status(500).json({ error: 'Video stream failed: ' + err.message });
            }
        });
        
        audioStream.on('error', (err) => {
            console.error('Audio stream error:', err);
            fs.unlink(tempVideoPath, () => {});
            fs.unlink(tempAudioPath, () => {});
            if (!res.headersSent) {
                res.status(500).json({ error: 'Audio stream failed: ' + err.message });
            }
        });
        
        // Handle client disconnect
        req.on('close', () => {
            console.log('Client disconnected during download');
            fs.unlink(tempVideoPath, () => {});
            fs.unlink(tempAudioPath, () => {});
        });
        
        // Timeout protection (30 minutes max)
        const timeout = setTimeout(() => {
            console.log('Download timeout reached');
            fs.unlink(tempVideoPath, () => {});
            fs.unlink(tempAudioPath, () => {});
            if (!res.headersSent) {
                res.status(408).json({ error: 'Download timeout' });
            }
        }, 30 * 60 * 1000);
        
        res.on('finish', () => {
            clearTimeout(timeout);
            console.log('Combined download completed successfully');
        });
        
    } catch (error) {
        console.error('Combined download error:', error);
        
        if (error.message.includes('Video unavailable')) {
            return res.status(400).json({ error: 'Video is unavailable' });
        }
        
        if (!res.headersSent) {
            res.status(500).json({ error: 'Combined download failed. Please try again.' });
        }
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 YouTube 4K Downloader Server running on port ${PORT}`);
    console.log(`📱 Open http://localhost:${PORT} in your browser`);
    console.log('✅ Server is ready to handle requests');
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\nReceived SIGINT. Graceful shutdown...');
    process.exit(0);
});

module.exports = app;