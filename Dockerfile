# Use the official Playwright image to ensure all browser dependencies are installed
FROM mcr.microsoft.com/playwright:v1.40.0-jammy

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json (if available)
COPY package*.json ./

# Install dependencies (Playwright browsers are already in the base image, but @playwright/test still needs its node module)
RUN npm install

# Copy the rest of the application
COPY . .

# Set default environment variables (can be overridden at runtime)
ENV HEADLESS=true
ENV TEST_ENV=sit
ENV TEST_TARGET=local

# Command to run tests. By default, it expects arguments or runs the default test script.
# Example usage: docker run <image_name> npm run test
CMD ["npm", "run", "test"]
