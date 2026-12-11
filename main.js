//Arrays
let streetCleaningInfo = [];
const daysOfWeekData = ["sun_data", "mon_data", "tue_data", "wed_data", "thur_data", "fri_data", "sat_data"];
const days = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const dayValue = {
    "MONDAY": 0,
    "TUESDAY": 1,
    "WEDNESDAY": 2,
    "THURSDAY": 3,
    "FRIDAY": 4,
    "SATURDAY": 5,
    "SUNDAY": 6
}
const PolylineType = Object.freeze({
    NO_PARKING: "noparking",
    NONE: "none",
    USER_DATA: "userdata"
})
const Confidence = Object.freeze({
    SOME: "0.25",
    MODERATE: "0.50",
    HIGH: "0.95"
})
const Difficulty = Object.freeze({
    LOW: "#5cc760",
    MODERATE: "#957d12",
    HIGH: "#954b12"
})
const streetParkingCookieName = "parkingCookie";
const uid = getUserCookie();

//Dictionary
const ids = new Map();

//Config
let importStreetCleaningData = false;
let importCenterlineData = false;
let editStreetCleaningData = false;
let zoomLimit;

//Variables
var map = L.map('map', {minZoom: 16, maxZoom: 18, zoom: 18}).setView([40.7128, -74.0060], 13);
const epsg2263 = "+proj=lcc +lat_1=41.03333333333333 +lat_2=40.66666666666666 +lat_0=40.16666666666666 +lon_0=-74 +x_0=300000.0000000001 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=us-ft +no_defs'";
let locationMarker;
let parkedCar = false;
let currentLatitude = 0;
let currentLongitude = 0;

//Leaflet Map
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

//Functions
function sleep(ms){
    return new Promise(resolve => setTimeout(resolve, ms));
}

function getUserCookie(){
    const match = document.cookie.split(';').find((row) => row.startsWith(streetParkingCookieName + '='));

    if(match){
        return decodeURIComponent(match.slice(streetParkingCookieName.length + 1));
    }

    const id = crypto.randomUUID();
    let cookie = `${streetParkingCookieName}=${encodeURIComponent(id)}; path=/`;
    document.cookie = cookie;
    return id;
}

function getLocation(){
    if("geolocation" in navigator){
        return new Promise((resolve, reject) =>{
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const latitude = position.coords.latitude;
                    const longitude = position.coords.longitude;
                    currentLatitude = latitude;
                    currentLongitude = longitude;
                    map.setView([latitude, longitude], 16);

                    console.log("getCurrentPosition");
                    //Create a marker to show user location
                    const locationIcon = L.divIcon({
                        className: '',
                        html :'<div class="locationIcon"><div class="pulse"></div><div class="dot"></div></div>',
                        iconSize: [16,16],
                        iconAnchor: [8,8]
                    })

                    if(locationMarker == null){
                        locationMarker = L.marker([latitude, longitude], {icon: locationIcon}).addTo(map);
                    }
                    else{
                        locationMarker.setLatLng([latitude, longitude]);
                    }
                    resolve([latitude, longitude]);
                },

                (error) => {
                    switch(error.code){
                        case error.PERMISSION_DENIED: //User did not give permission to use geolocation, use IP instead
                            fetch("https://ipapi.co/json/")
                                .then((response) => response.json())
                                .then((data) => {
                                    const latitude = data.latitude;
                                    const longitude = data.longitude;
                                    map.setView([latitude, longitude], 16);

                                    console.log("Error");
                                });
                            break;
                    }
                }
            );
        })
    }
}

function getDate(){
    return new Date();
}

function getDay(){
    let date = getDate();
    let day = date.getDay();

    return day;
}

function getTime(){
    let date = getDate();
    let hour = date.getHours();
    let minute = date.getUTCMinutes();

    return [hour,minute];
}

//Check if the current day matches the day a street will be unavailable for parking
function isMatchingDay(unavailable_days){
    const day = days[getDay() - 1];

    for(let i = 0; i < unavailable_days.length; i++){
        if (day === unavailable_days[i]){
            return true;
        }
    }

    return false;
}

function newConvertTime(time){
    if(time == "NOON"){
        return [12,0];
    }
    else if(time == "MIDNIGHT"){
        return [0,0];
    }
    else{
        let result = time.match(/(\d{1,2})(?::(\d{2}))?(AM|PM)/);
        let hour = result[1];
        let minute = result[2];
        let meridiem = result[3];

        if(meridiem == "AM"){
            return [hour, minute];
        }
        else if(meridiem == "PM"){
            if(hour == 12){
                return [hour, minute];
            }
            else{
                return [hour + 12, minute];
            }
        }
    }
}

//Check if the current time is between the time of when the street is unavailable
function isMatchingTime(time){
    let currentTime = getTime();
    const startTime = newConvertTime(time[1]);
    const endTime = newConvertTime(time[2]);

    if((currentTime[0] >= startTime[0]) && (currentTime[1] >= startTime[1])){
        if((currentTime[0] <= endTime[0]) && (currentTime[1] <= endTime[1])){
            return true;
        }
    }

    return false;
}

//Check if time are within 1 hour apart from each other
function isInTimeRange(time,time2){
    let hour = time[0] * 60;
    let minute = time[1];
    let total = hour + minute;
    let hour2 = time2[0] * 60;
    let minute2 = time2[1];
    let total2 = hour2 + minute2;

    let difference = Math.abs(total - total2);
    console.log(difference);

    if(difference <= 60){
        console.log("Within the hour");
        return true
    }
    
    return false;
}
/* 
async function loadUserData(bounds) {
    console.log("Loading user data")
 
    const minLatitude = bounds.getSouth();
    const maxLatitude = bounds.getNorth();
    const minLongitude = bounds.getWest();
    const maxLongitude = bounds.getEast();

    const response = await fetch(`https://cisc-4900-project-repository.onrender.com/getUserData?minLatitude=${minLatitude}&maxLatitude=${maxLatitude}&minLongitude=${minLongitude}&maxLongitude=${maxLongitude}`);
    const data = await response.json();

    data.forEach(point => {
        const day = point.day;
        const time = point.time;

        //Check if the day is the same as the current day
        if(getDay() == day){
            //Check if the data is within an hour range of the current time
            if(isInTimeRange(getTime(), time)){
                //Create polyline
                const latnLong = [
                    [point.location[1], point.location[0]],
                    [point.location[3], point.location[2]]
                ]

                let polyline = L.polyline(latnLong, {
                    color: '#e2d115',
                    weight: 5,
                    opacity: 0.5
                })
                polyline.addTo(map);
                polyline.bindTooltip("Test");

                ids[point.order_number] = polyline;   
            }
        }
    })
}
 */
async function loadStreetCleaningData(bounds) {
    console.log("Loading street cleaning data");
    const minLatitude = bounds.getSouth();
    const maxLatitude = bounds.getNorth();
    const minLongitude = bounds.getWest();
    const maxLongitude = bounds.getEast();

    const streetCleaningResponse = await fetch(`https://cisc-4900-project-repository.onrender.com/getStreetCleaningData?minLatitude=${minLatitude}&maxLatitude=${maxLatitude}&minLongitude=${minLongitude}&maxLongitude=${maxLongitude}`);
    const streetCleaningData = await streetCleaningResponse.json();

    const userDataResponse = await fetch(`https://cisc-4900-project-repository.onrender.com/getUserData`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ orderNumbers: Object.keys(streetCleaningData)})
    });
    const userData = await userDataResponse.json();

    let orderNumberSet = new Set(ids.keys());
    const hour = new Date().getHours();
    Object.entries(streetCleaningData).forEach(([orderNumber, points]) => {
        let description, polyline;
        let polylineType = PolylineType.NONE;
        let refPoint = points[0];
        // If the current street has already been drawn, do not draw it again
        if (ids.has(orderNumber)){
            orderNumberSet.delete(orderNumber);
            return;
        }
        for (const point of points) {
            if (polylineType == PolylineType.NONE && point.latitude && point.latitude2 != null) {
                // Check if there is no parking anytime 
                if(point.unavailable_days[0] == "NO PARKING ANYTIME"){
                    polylineType = PolylineType.NO_PARKING;
                    description = "NO PARKING ANYTIME";
                }

                // Check if street cleaning will happen soon 
                if(isMatchingDay(point.unavailable_days)){
                    //Check time
                    if(isMatchingTime(point.time, point.order_number)){
                        console.log("MATCHING TIME");
                        polylineType = PolylineType.NO_PARKING;
                        description = "No parking from " + point.unavailable_days;
                        console.log(description);
                    }
                    else{
                        //console.log(point.time);
                    }
                }
            }
        } 

        // Check if user data is available, only if it is not NO PARKING.

        let dayOfWeek = daysOfWeekData[new Date().getDay()]
        console.log("day of week: " + dayOfWeek);
        if (polylineType != PolylineType.NO_PARKING && Object.hasOwn(userData, orderNumber) && 
        userData[orderNumber][dayOfWeek] != null && Object.hasOwn(userData[orderNumber][dayOfWeek], hour) && 
        userData[orderNumber][dayOfWeek][hour] != null) {
            currentHourData = userData[orderNumber][dayOfWeek][hour];
            console.log("drawing poly line data for user ");
            polyline = getUserDataPolyline(refPoint, currentHourData);
            polylineType = PolylineType.USER_DATA;
        }

        if (polylineType == PolylineType.NO_PARKING) {
            //console.log("Create polyline");
            const latnLong = [
                [refPoint.latitude, refPoint.longitude],
                [refPoint.latitude2, refPoint.longitude2]
            ]

            polyline = L.polyline(latnLong, {
                color: '#a92727',
                weight: 5,
                opacity: 0.5
            })

            polyline.bindTooltip(description);
        }

        if (polyline != undefined) {
            polyline.addTo(map);
            ids[orderNumber] = polyline;
        }
    })

    for(const orderNumber of orderNumberSet){
        let polyline = ids[orderNumber];
        polyline.remove();
        map.removeLayer(polyline);
        ids.delete(orderNumber);
    }
}

function getUserDataPolyline(point, currentHourData) {
    const passes = currentHourData.passing_score; 
    const parks = currentHourData.parking_score; 
    const totalHistoricPasses = currentHourData.parking_total;
    const totalHistoricParks = currentHourData.passing_total;

    let confidence, confidenceKey, difficulty, difficultyKey;
    let useHistoric = false;

    // Judge confidence level based on how much recent data we have
    if (passes + parks < 5) { 
        confidence = Confidence.SOME;
        confidenceKey = "SOME";
        if (totalHistoricPasses + totalHistoricParks > 20) {
            useHistoric = true;
        } 
    } else if (passes + parks < 15) {
        confidence = Confidence.MODERATE;
        confidenceKey = "MODERATE";
    } else {
        confidence = Confidence.HIGH;
        confidenceKey = "HIGH";
    }

    // Judge difficulty level based on parking & passing data
    const difficultyRatio = useHistoric ? calculateDifficultyRatio(totalHistoricPasses, totalHistoricParks) : calculateDifficultyRatio(passes, parks);
    if (difficultyRatio < 0.35) {
        difficulty = Difficulty.LOW;
        difficultyKey = "LOW";
    } else if (difficultyRatio < 0.50) { 
        difficulty = Difficulty.MODERATE;
        difficultyKey = "MODERATE";
    } else {
        difficulty = Difficulty.HIGH;
        difficultyKey = "HIGH";
    }

    // Create the polyline based on the difficulty & confidence level
    const latnLong = [
        [point.latitude, point.longitude],
        [point.latitude2, point.longitude2]
    ]

    let polyline = L.polyline(latnLong, {
        color: difficulty,
        weight: 5,
        opacity: confidence
    })
    polyline.bindTooltip(`Difficulty: ${difficultyKey}, Confidence: ${confidenceKey}. Total user-submitted data: ${totalHistoricPasses + totalHistoricParks}`);
    return polyline;
}

function calculateDifficultyRatio(passes, parks) {
    // The lower the ratio, the easier it is to park. 
    return (passes + 1) / (passes + parks + 3)
}

async function fetchandLoadData(){
    //Testing polyline
    const latnLong = [
        [40.684186554855,  -73.992192911393],
        [40.683551945806, -73.992624221058]
    ]
   
    L.polyline(latnLong, {
        color: 'blue',
        weight: 100,
        opacity: 1
    }).addTo(map);
    console.log('Fetch data');

    const centerlineResponse = await fetch('./centerline.csv');
    const centerlineData = await centerlineResponse.text();

    //Import data into tables in database
    if(importCenterlineData == true){
        await fetch("https://cisc-4900-project-repository.onrender.com/importCenterlineData",{
            method: "POST",
            headers: {
            "Content-Type": "text/csv"
        },
        body: centerlineData
        });
    }

    if(importStreetCleaningData == true){
        const response = await fetch('./filteredStreetCleaning.json');
        const data = await response.json();

        const response2 = await fetch("https://cisc-4900-project-repository.onrender.com/import",{
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });
    }

    if(editStreetCleaningData == true){
        const response = await fetch("https://cisc-4900-project-repository.onrender.com/editStreetCleaning",{
            method: "POST",
        });
    }
  
    map.on("moveend", function(){
        const bounds = map.getBounds();
        loadStreetCleaningData(bounds);
        //loadUserData(bounds);
    })
    
}

/*
function findDay(unavailableDay){
    let currentDay = days[getDay()-1];

    if(unavailableDay.length == 1){
        if(unavailableDay[0].includes("-")){
            let d = unavailableDay[0].split("-");
            let startingDay = dayValue[d[0]];
            let endingDay = dayValue[d[1]];
            let numDays = Math.abs(startingDay - endingDay);
            
            for(let i = 0; i <= numDays; i++){
                if(currentDay == days[startingDay + i]){
                    console.log("Found day");
                    return true;
                }
            }

            return false;
        }
    }

    for(let i = 0; i < unavailableDay.length; i++){
        if(unavailableDay[i] == currentDay){
            return true;
        }
    }

    return false;
}*/

//UI
const parkingButton = document.getElementById("ParkingButton");
const cancelParkingButton = document.getElementById("CancelParkingButton");
const parkingFrame = document.getElementById("ParkingFrame");
const confirmButton = document.getElementById("ConfirmButton");
const declineButton = document.getElementById("DeclineButton");
const returnButton = document.getElementById("Return");

let isParking = false;

let stopwatch;
let startTime = 0;
let timePassed = 0;
let promptEnabled = false;

function updateStopwatch(){
    if(isParking == true){
        let currentTime = Date.now();
        timePassed = currentTime - startTime;

        let hours = Math.floor(timePassed / (1000 * 60 * 60));
        let minutes = Math.floor(timePassed / (1000 * 60) % 60);
        let seconds = Math.floor(timePassed / 1000 % 60);
        hours = String(hours).padStart(2,"0");
        minutes = String(minutes).padStart(2,"0");
        seconds = String(seconds).padStart(2,"0");

        parkingButton.textContent = `${hours}:${minutes}:${seconds}\nFound Parking`;
    }
}

function promptConfirmation(){
    promptEnabled = true;
    parkingFrame.style.opacity = 100;

    return new Promise((resolve) => {
        confirmButton.addEventListener("click", async function(){
            promptEnabled = false;
            parkingFrame.style.opacity = 0;
            resolve(true);
        });

        declineButton.addEventListener("click", async function(){
            promptEnabled = false;
            parkingFrame.style.opacity = 0;
            resolve(false);
        });
    });
}

let locations = new Set();
parkingButton.addEventListener("click", async function(){
    //User has a parked car
    if(parkedCar == true){
        let result = await promptConfirmation();
        console.log(result);
        if(result == true){
            //Remove parking data from database
            console.log("Remove user data from database");
            fetch("https://cisc-4900-project-repository.onrender.com/removeParkingInfo",{
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({uid:uid})
            });

            console.log("Finished???");
            parkedCar = false;
            parkingButton.style.backgroundColor = "rgb(15, 222, 98)";
            parkingButton.textContent = "Start Parking";
        }
    }
    else{
        if(isParking == false){
            cancelParkingButton.style.opacity = 100;

            isParking = true;
            parkingButton.style.backgroundColor = "red";
            parkingButton.textContent = "00:00:00\nStop Parking";

            const timeStarted = getTime(); //Time the user started parking
            startTime = Date.now() - timePassed;
            stopwatch = setInterval(updateStopwatch, 10);

            while(isParking == true){      
                await updateUserParkingState();

                //Every 5 seconds get the user's current location
                await sleep(5000); 
            }
        }
        else{
            if(promptEnabled == false){
                let result = await promptConfirmation();
                console.log("Confirm Parking");

                if(result == true){
                    cancelParkingButton.style.opacity = 0;
                    // Add user's current location to parking data, in case they arrived before the
                    // latest update. 
                    await updateUserParkingState();

                    isParking = false;
                    parkedCar = true;
                    parkingButton.style.backgroundColor = "rgb(255, 163, 71)";
                    parkingButton.textContent = "Unpark Car";
                    
                    const response = fetch("https://cisc-4900-project-repository.onrender.com/importUserData",{
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            uid: uid,
                            locations: [...locations],
                            startTime: startTime,
                            endTime: Date.now()
                        })
                    });

                    clearInterval(updateStopwatch);
                    locations.clear();
                    stopwatch = null;
                    startTime = 0;
                    timePassed = 0;
                }          
            }
        }       
    }
})


async function updateUserParkingState(coordinate){
    const [latitude, longitude] = await getLocation();
    console.log(latitude, longitude);
    console.log("Match to cloest street");
    const response = await fetch("https://cisc-4900-project-repository.onrender.com/getStreetWithCoordinate",{
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            latitude: latitude,
            longitude: longitude
        })
    });

    const data = await response.json();
                
    const coordinateOne = JSON.stringify(data.coordinates[0]).replace(/[\[\]]/g, "").split(",");
    const coordinateTwo = JSON.stringify(data.coordinates[1]).replace(/[\[\]]/g, "").split(",");

    const orderNumberResponse = await fetch(`https://cisc-4900-project-repository.onrender.com/getStreetOrderNumberByCoordinate?latitude1=${coordinateOne[1]}&longitude1=${coordinateOne[0]}&latitude2=${coordinateTwo[1]}&longitude2=${coordinateTwo[0]}`);
    const orderNumberJson = await orderNumberResponse.json();
    const orderNumber = orderNumberJson[0].order_number;

    console.log("Adding order number " + orderNumber);
    locations.add(orderNumber);
}

cancelParkingButton.addEventListener("click", async function(){
    if(isParking == true && promptEnabled == false){
        let result = await promptConfirmation();

        if(result == true){
            cancelParkingButton.style.opacity = 0;

            isParking = false;
            parkingButton.style.backgroundColor = "rgb(15, 222, 98)";
            parkingButton.textContent = "Start Parking";

            clearInterval(updateStopwatch);
            stopwatch = null;
            startTime = 0;
            timePassed = 0;
        }
    }
})

returnButton.addEventListener("click", async function(){
    map.setView([currentLatitude, currentLongitude], 16);
})

/*
confirmButton.addEventListener("click", async function(){
    if(isParking == true && parkingFrame.style.opacity == 100){
        cancelParkingButton.style.opacity = 0;
        isParking = false;
        parkingButton.style.backgroundColor = "rgb(15, 222, 98)";
        parkingButton.textContent = "Start Parking";

        clearInterval(updateStopwatch);
        stopwatch = null;
        startTime = 0;
        timePassed = 0;

        parkingFrame.style.opacity = 0;
    }
})
*/

/*
declineButton.addEventListener("click", async function(){
    if(isParking == true && cancelParkingFrame.style.opacity == 100){
        parkingFrame.style.opacity = 0;
    }
})
*/

async function main(){
    //Check if the user parked their car already

    const response = await fetch("https://cisc-4900-project-repository.onrender.com/getParkingInfo",{
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({uid:uid})
    });

    const data = await response.json();
    
    if(data[0] != null){
        parkedCar = true;
        parkingButton.style.backgroundColor = "rgb(255, 163, 71)";
        parkingButton.textContent = "Unpark Car";
    }
    else{
        console.log("Null");
    }

    await fetchandLoadData();
}

async function testFunction(){
    let latitude = 40.68208582694634;
    let longitude = -73.98675108035756;

    const response = await fetch("https://cisc-4900-project-repository.onrender.com/getStreetWithCoordinate",{
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            latitude: latitude,
            longitude: longitude
        })
    });
}

//testFunction();
getLocation();
main();

