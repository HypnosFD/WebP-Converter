const express = require("express");
const { exec } = require("child_process");
const fs = require("fs").promises;
const path = require("path");
const multer = require("multer");

const openModule = require("open");
const openBrowser = openModule.default || openModule;

const app = express();

const INITIAL_PORT = 3000;
const PORT_FILE = path.join(__dirname, ".webp_server_port");
const INPUT_DIR = "images";
const OUTPUT_DIR = "webp";
const SINGLE_INPUT_DIR = "single_input";
const PUBLIC_DIR = "public";

const storage = multer.diskStorage({
  destination: async function (req, file, cb) {
    try {
      await fs.mkdir(path.join(__dirname, SINGLE_INPUT_DIR), {
        recursive: true,
      });
      cb(null, SINGLE_INPUT_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: function (req, file, cb) {
    cb(null, file.originalname);
  },
});
const upload = multer({ storage: storage });

async function cleanupSingleInput() {
  try {
    const dir = path.join(__dirname, SINGLE_INPUT_DIR);
    try {
      await fs.access(dir);
    } catch (e) {
      return;
    }

    const files = await fs.readdir(dir);
    for (const file of files) {
      await fs.unlink(path.join(dir, file));
    }
    console.log("🧹 Cleaned up temporary single_input directory.");
  } catch (e) {
    console.error("Error cleaning up single_input:", e);
  }
}
cleanupSingleInput();

async function getPreferredPort() {
  try {
    const port = await fs.readFile(PORT_FILE, "utf8");
    const portNumber = parseInt(port.trim());
    if (portNumber > 1024) {
      return portNumber;
    }
  } catch (e) {
  }
  return INITIAL_PORT;
}

async function saveUsedPort(port) {
  try {
    await fs.writeFile(PORT_FILE, port.toString(), "utf8");
  } catch (e) {
    console.error("Failed to save port to file:", e);
  }
}

app.use(express.static(path.join(__dirname, PUBLIC_DIR)));
app.use("/images", express.static(path.join(__dirname, INPUT_DIR)));
app.use("/webp", express.static(path.join(__dirname, OUTPUT_DIR)));
app.use(
  "/single_input",
  express.static(path.join(__dirname, SINGLE_INPUT_DIR))
);

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept"
  );
  next();
});

app.get("/api/convert", (req, res) => {
  console.log("--- Starting WebP Conversion Script ---");
  exec("ConvertWebP.bat", (error, stdout, stderr) => {
    if (error) {
      console.error(`Exec error: ${error.message}`);
      return res
        .status(500)
        .send({
          success: false,
          message: `Conversion failed. Check console for details. Batch Output: ${
            stdout || stderr
          }`,
        });
    }
    if (stderr) {
      console.warn(`Script stderr: ${stderr.trim()}`);
    }
    console.log("--- WebP Conversion Completed ---");
    if (stdout.trim()) {
      console.log(`Script stdout: ${stdout}`);
    }
    res.send({ success: true, message: "Conversion completed successfully." });
  });
});

app.post("/api/single-convert", upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res
      .status(400)
      .json({ success: false, message: "No file uploaded." });
  }

  const filename = req.file.filename;
  const inputPath = path.join(__dirname, SINGLE_INPUT_DIR, filename);
  const outputFilename = `${path.parse(filename).name}.webp`;
  const outputPath = path.join(__dirname, SINGLE_INPUT_DIR, outputFilename);

  const quality = req.query.quality || 75;
  const effort = req.query.effort || 4;
  const lossless = req.query.lossless === "true";

  let command = `cwebp -q ${quality} -m ${effort} "${inputPath}" -o "${outputPath}"`;
  if (lossless) {
    command = `cwebp -lossless -m ${effort} "${inputPath}" -o "${outputPath}"`;
  }

  console.log(`Executing: ${command}`);

  exec(command, async (error, stdout, stderr) => {
    if (error) {
      console.error(`Exec error: ${error.message}`);
      return res
        .status(500)
        .json({
          success: false,
          message: `Conversion failed: ${error.message}`,
        });
    }

    console.log("✅ Conversion completed, getting file sizes...");

    let originalSize = 0;
    let webpSize = 0;
    try {
      const originalStats = await fs.stat(inputPath);
      const webpStats = await fs.stat(outputPath);
      originalSize = originalStats.size;
      webpSize = webpStats.size;
      console.log(
        `📊 File sizes: Original=${originalSize} bytes, WebP=${webpSize} bytes`
      );
    } catch (e) {
      console.error("❌ Error getting file stats:", e);
    }

    const response = {
      success: true,
      message: "Conversion successful",
      original: `/single_input/${filename}`,
      webp: `/single_input/${outputFilename}`,
      originalSize: originalSize,
      webpSize: webpSize,
    };

    console.log("📤 Sending response:", response);
    res.json(response);
  });
});

app.get("/api/list-images", async (req, res) => {
  try {
    try {
      await fs.access(path.join(__dirname, OUTPUT_DIR));
    } catch (e) {
      return res.json({ success: true, images: [] });
    }
    const webpFiles = await fs.readdir(path.join(__dirname, OUTPUT_DIR));
    const originalFiles = await fs.readdir(path.join(__dirname, INPUT_DIR));

    const convertedNames = webpFiles
      .filter((file) => path.extname(file).toLowerCase() === ".webp")
      .map((file) => path.parse(file).name);

    const imageList = convertedNames.map((name) => {
      let originalFile = originalFiles.find(
        (file) => path.parse(file).name === name
      );
      let originalExtension = originalFile
        ? path.extname(originalFile).toLowerCase()
        : ".jpg";

      return {
        name: name,
        original: `/images/${name}${originalExtension}`,
        webp: `/webp/${name}.webp`,
      };
    });

    res.json({ success: true, images: imageList });
  } catch (err) {
    console.error("Error listing images:", err);
    res
      .status(500)
      .json({ success: false, message: "Could not read image directories." });
  }
});

function startServer(portToTry, isFirstAttempt = true) {
  const server = app.listen(portToTry, async () => {
    const serverAddress = server.address();
    if (!serverAddress || typeof serverAddress === "string") {
      server.close();
      return;
    }

    const actualPort = serverAddress.port;
    const address = `http://localhost:${actualPort}`;

    console.log(`\n======================================================`);
    console.log(`  🚀 WebP Comparison Server running at: ${address}`);
    console.log(`======================================================`);

    await saveUsedPort(actualPort);

    await openBrowser(address);
  });

  if (isFirstAttempt) {
    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.warn(
          `Port ${portToTry} is busy. Switching to a random available port...`
        );
        server.close(() => startServer(0, false));
      } else {
        console.error("Server failed to start:", err);
      }
    });
  } else {
    server.on("error", (err) => {
      console.error("Server failed to start on random port:", err);
    });
  }
}

(async () => {
  const preferredPort = await getPreferredPort();
  console.log(`Initial attempt on port: ${preferredPort}`);
  startServer(preferredPort, true);
})();
