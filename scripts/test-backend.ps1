# Partie 15.1 — Test rapide du backend (à lancer après `npm run dev:backend`)
Start-Sleep -Seconds 3
$sante = Invoke-RestMethod -Uri "http://localhost:3001/api/health" -Method Get
$sante | Format-List

$corps = @{ prixSaisi = 600000; codeArticle = "12.04"; epicentre = "OUAGADOUGOU" } | ConvertTo-Json
$res = Invoke-RestMethod -Uri "http://localhost:3001/api/offres/verifier-ligne" -Method Post -ContentType "application/json" -Body $corps
$res | Format-List
