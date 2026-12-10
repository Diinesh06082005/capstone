# TerraGuard-Landslide

### AI-Powered Early Warning and Landslide Risk Monitoring System for North-Eastern India

TerraGuard-Landslide is an AI/ML-based landslide risk monitoring prototype designed to assess potential landslide threats by combining visual analysis with environmental parameters. It uses a tri-modal approach to identify potential landslide conditions and estimate associated risk levels.

---

## 🌍 Project Overview

Landslides are a recurring natural hazard in the North-Eastern region of India, where geographical terrain, rainfall, soil conditions, and other environmental factors contribute to slope instability.

TerraGuard addresses this challenge through a multi-modal risk assessment approach combining:

- **Visual Risk Assessment:** Analyzes terrain imagery to identify visual indicators associated with landslides.
- **Environmental Risk Assessment:** Uses environmental parameters such as rainfall, slope, and soil saturation to estimate landslide probability.
- **Risk Fusion:** Combines visual and environmental predictions into a unified risk score.

The objective is to develop an intelligent monitoring system that can support the early identification of potentially hazardous conditions.

## 🎯 Key Features

- Image-based landslide classification.
- Environmental parameter-based risk prediction.
- Rainfall, slope, and soil saturation analysis.
- Fusion of visual and tabular model predictions.
- Autoencoder-based spatial anomaly heatmap.
- Gradient-based feature attribution for environmental inputs.
- Live feedback logging and replay-buffer support.
- Continual learning through ground-truth feedback.
- Environmental risk assessment without requiring an image.

## 🧠 System Architecture

TerraGuard follows a multi-stage risk assessment pipeline powered by three machine learning models.

### 1. Visual Risk Assessment — CNN

**Model:** MobileNetV2  
**File:** `cnn_model.keras`

Analyzes input terrain imagery and classifies it as either landslide or non-landslide.

### 2. Spatial Anomaly Detection — Autoencoder

**Model:** Convolutional Autoencoder  
**File:** `autoencoder_model.keras`

Reconstructs the input terrain image. Reconstruction errors are used to generate an anomaly heatmap highlighting potentially unusual regions.

### 3. Environmental Risk Assessment — Tabular Neural Network

**Model:** Tabular Neural Network  
**File:** `tabular_model.keras`

Processes environmental parameters, including:

| Parameter | Description |
|---|---|
| Rainfall | Rainfall measurements over 24 hours |
| Slope | Terrain steepness |
| Soil Saturation | Estimated soil moisture saturation |

The environmental model estimates landslide probability based on these inputs.

### 4. Risk Assessment and Fusion

The system combines the outputs of visual and environmental assessment components.

Key variables include:

- `visual_risk` – Visual model risk estimate.
- `tab_prob` – Tabular model probability.
- `fused_risk` – Combined risk estimate.

The visual score incorporates CNN classification and autoencoder anomaly information. It is then fused with the tabular prediction to produce an overall risk level:

- **Low**
- **Moderate-High**
- **High**

## 🛠️ Technology Stack

- **Programming Language:** Python
- **Machine Learning:** TensorFlow / Keras
- **Computer Vision:** MobileNetV2, Convolutional Autoencoder
- **Data Processing:** NumPy, Pandas
- **Application Framework:** Streamlit
- **Model Storage:** Keras (`.keras`)

## 📂 Repository Structure

```text
TerraGuard-Landslide/
│
├── app.py
├── cnn_model.keras
├── autoencoder_model.keras
├── tabular_model.keras
├── requirements.txt
│
├── demo_test_samples/
│   ├── BigSur1_May20SlideDES.jpg
│   ├── images.jpg
│   ├── images (1).jpg
│   └── images (2).jpg
│
├── live_feedback_log.csv
├── replay_buffer.npz
│
└── README.md
```

## ⚙️ Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/Rajnarayanan28/TerraGuard-Landslide.git
cd TerraGuard-Landslide
```

### 2. Create a virtual environment

```bash
python -m venv .venv
```

Activate it on Windows:

```powershell
.venv\Scripts\activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Run the application

```bash
streamlit run app.py
```

The application will be available locally through the Streamlit URL displayed in your terminal.

## 🗺️ Target Region

The project focuses on the North-Eastern region of India, an area where landslide monitoring and risk assessment are particularly important due to its terrain and environmental conditions.

## 🚀 Future Improvements

- Integration of real-time rainfall and weather data.
- Geographical visualization of landslide-prone regions.
- Improved model accuracy through expanded datasets.
- Real-time monitoring and automated alerts.
- Integration of additional environmental and geological parameters.
- Further evaluation using historical landslide events.

## ⚠️ Disclaimer

TerraGuard-Landslide is an experimental academic project. Its predictions are intended for research and demonstration purposes and should not be considered official disaster warnings or a replacement for professional geological assessments.

## 👨‍💻 Contributor.   

**[Rajnarayanan28](https://github.com/Rajnarayanan28)**  

Streamlit application, base model integration, and continual-learning pipeline.
