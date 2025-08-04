# YouTube 4K Video Downloader 🎥

A professional, fast, and secure YouTube video downloader web application that allows users to download videos in 4K quality and convert them to various formats including MP3 audio.

## ✨ Features

- **4K Quality Downloads** - Download videos in stunning 4K, 2K, Full HD, and other high-quality formats
- **Audio Extraction** - Convert YouTube videos to high-quality MP3 audio files
- **Lightning Fast** - Optimized for speed with efficient streaming
- **100% Secure** - No registration required, privacy protected
- **Mobile Responsive** - Works perfectly on desktop, tablet, and mobile devices
- **Modern UI** - Beautiful, intuitive interface with Tailwind CSS
- **SEO Optimized** - Built with high-volume, low-competition keywords
- **Rate Limited** - Built-in protection against abuse
- **Error Handling** - Comprehensive error handling and user feedback

## 🚀 Supported Formats

### Video Formats
- **MP4** - 4K (2160p), 2K (1440p), Full HD (1080p), HD (720p), SD (480p), Low (360p)
- **WebM** - Various qualities available

### Audio Formats
- **MP3** - High Quality (320kbps), Good Quality (256kbps), Standard Quality (128kbps)
- **M4A** - High-quality audio format

## 📋 Prerequisites

Before running this application, make sure you have the following installed:

- **Node.js** (version 14.0.0 or higher)
- **npm** (version 6.0.0 or higher)

## 🛠️ Installation

1. **Clone or download the project files**
   ```bash
   # If you have git installed
   git clone <repository-url>
   cd youtube-4k-downloader
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the server**
   ```bash
   npm start
   ```
   
   For development with auto-restart:
   ```bash
   npm run dev
   ```

4. **Open your browser**
   Navigate to `http://localhost:3000`

## 🎯 Usage

1. **Paste YouTube URL** - Copy and paste any valid YouTube video URL
2. **Get Video Info** - Click "Get Video" to fetch video metadata
3. **Choose Format** - Select between MP4 video or MP3 audio
4. **Select Quality** - Choose your preferred quality/bitrate
5. **Download** - Click the download button to start downloading

### Example URLs
```
https://www.youtube.com/watch?v=dQw4w9WgXcQ
https://youtu.be/dQw4w9WgXcQ
```

## 🏗️ Project Structure

```
youtube-4k-downloader/
├── index.html          # Frontend React application
├── server.js           # Backend Express server
├── package.json        # Dependencies and scripts
└── README.md          # This file
```

## 🔧 API Endpoints

### POST `/api/validate`
Validate YouTube URL and fetch video metadata.

**Request Body:**
```json
{
  "url": "https://www.youtube.com/watch?v=VIDEO_ID"
}
```

**Response:**
```json
{
  "title": "Video Title",
  "duration": "3:45",
  "views": "1.2M",
  "author": "Channel Name",
  "thumbnail": "https://...",
  "availableQualities": ["2160p", "1440p", "1080p", "720p"],
  "availableAudioQualities": ["320kbps", "256kbps", "128kbps"]
}
```

### POST `/api/download`
Download video or audio in specified format and quality.

**Request Body:**
```json
{
  "url": "https://www.youtube.com/watch?v=VIDEO_ID",
  "format": "mp4",
  "quality": "1080p"
}
```

**Response:** Binary file stream

### GET `/api/health`
Health check endpoint.

**Response:**
```json
{
  "status": "OK",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## 🛡️ Security Features

- **Rate Limiting** - 100 requests per 15 minutes per IP
- **Input Sanitization** - All user inputs are sanitized
- **URL Validation** - Strict YouTube URL validation
- **Helmet.js** - Security headers protection
- **CORS Protection** - Configured for secure cross-origin requests

## 🎨 SEO Optimization

This application is optimized for search engines with:

- **Target Keywords**: youtube downloader, 4k video downloader, youtube to mp4, youtube to mp3
- **Meta Tags**: Comprehensive meta descriptions and keywords
- **Open Graph**: Social media sharing optimization
- **Semantic HTML**: Proper HTML structure for SEO
- **Mobile-First**: Responsive design for better mobile rankings

## 📱 Browser Compatibility

- ✅ Chrome (latest)
- ✅ Firefox (latest)
- ✅ Safari (latest)
- ✅ Edge (latest)
- ✅ Mobile browsers

## ⚠️ Legal Disclaimer

**Important**: This tool is for educational and personal use only. Users are responsible for:

- Respecting YouTube's Terms of Service
- Complying with copyright laws in their jurisdiction
- Not using downloaded content for commercial purposes without permission
- Ensuring they have the right to download the content

## 🔧 Configuration

### Environment Variables

You can configure the application using environment variables:

```bash
# Server port (default: 3000)
PORT=3000

# Node environment
NODE_ENV=production
```

### Rate Limiting

To modify rate limiting, edit the `limiter` configuration in `server.js`:

```javascript
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // requests per windowMs
    message: {
        error: 'Too many requests from this IP, please try again later.'
    }
});
```

## 🐛 Troubleshooting

### Common Issues

1. **"Video unavailable" error**
   - Check if the video is public and not region-restricted
   - Ensure the URL is correct and accessible

2. **Download fails**
   - Try a different quality/format
   - Check your internet connection
   - Some videos may have download restrictions

3. **Server won't start**
   - Ensure Node.js is installed correctly
   - Check if port 3000 is available
   - Run `npm install` to install dependencies

4. **"Too many requests" error**
   - Wait 15 minutes before trying again
   - Rate limiting is in place to prevent abuse

### Debug Mode

To run in debug mode with detailed logging:

```bash
DEBUG=* npm start
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [ytdl-core](https://github.com/fent/node-ytdl-core) - YouTube video downloader library
- [Express.js](https://expressjs.com/) - Web framework for Node.js
- [React](https://reactjs.org/) - Frontend library
- [Tailwind CSS](https://tailwindcss.com/) - Utility-first CSS framework
- [Font Awesome](https://fontawesome.com/) - Icon library

## 📞 Support

If you encounter any issues or have questions, please:

1. Check the troubleshooting section above
2. Search existing issues on GitHub
3. Create a new issue with detailed information

---

**Made with ❤️ for the YouTube community**

*Remember to use this tool responsibly and respect content creators' rights.*