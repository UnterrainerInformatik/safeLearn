FROM node:26-alpine

# Make app directory in the container.
RUN mkdir /app

# Copy whole code to app directory.
COPY site/ /app
# Copy MD directory to app directory.
COPY md/ /app/md
# Copy the assets folder to app directory.
COPY assets/ /app/assets
# Copy the middlewares folder to app directory.
COPY middlewares/ /app/middlewares
# Copy the css folder to app directory.
COPY css/ /app/css
# The interface catalogs and the modules server and browser share; app.js and
# obsidian.js import them, with or without the exam module.
COPY i18n/ /app/i18n
# The exam module. Loaded only when EXAM_MODULE=on; shipped either way, so one
# image serves every deployment.
COPY exam/ /app/exam
# The administration pages for teachers. app.js imports them on every instance,
# so an image without them does not start.
COPY admin/ /app/admin
# The core skills the MCP endpoint hands to teachers (skill-distribution).
# Shipped with the image, so a skill always matches the server it describes;
# an instance's own skills come from a read-only mount at /app/skills-instance.
COPY skills/ /app/skills

# Copy package.json app directory.
COPY package.json /app
COPY package-lock.json /app
COPY *.js /app
COPY *.css /app
# The start page a deployment falls back to when it sets no START_PAGE. Without
# it in the image that fallback is redirected to itself.
COPY index.html /app

# make app directory as the working directory.
WORKDIR /app

# Install dependencies.
RUN npm install --omit=dev

# Expose the port
EXPOSE 8080

# Start the process
CMD ["npm", "run", "prod"]