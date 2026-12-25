const fs = require("fs");
const path = require("path");

const inputFile = path.join(__dirname, "input.json");
const outputFile = path.join(__dirname, "output.txt");

try {
  const json = JSON.parse(fs.readFileSync(inputFile, "utf8"));

  // 压缩成单行 JSON
  const compressed = JSON.stringify(json);

  fs.writeFileSync(outputFile, compressed, "utf8");

  console.log("Done!");
  console.log(`Output: ${outputFile}`);
} catch (err) {
  console.error("Error:", err.message);
}
