FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
COPY vendor ./vendor
RUN pip install --no-cache-dir --no-deps ./vendor/pwdlib-0.4.2-py3-none-any.whl
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
