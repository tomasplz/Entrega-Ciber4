FROM python:3.13-slim-bookworm
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && mkdir /data && chown 10001:10001 /data
COPY static ./static
COPY report.py server.py index.html seed.json ./
USER 10001:10001
ENV PYTHONDONTWRITEBYTECODE=1
EXPOSE 5000
CMD ["gunicorn","--no-control-socket","--bind=0.0.0.0:5000","--threads=4","--worker-tmp-dir=/tmp","server:app"]
