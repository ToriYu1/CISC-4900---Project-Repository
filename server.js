//Variables
const express = require('express');
const cors = require('cors');
const { pool, getAllData } = require('./database');
const app = express();
const PORT = process.env.PORT || 3000;
const proj4 = require('proj4');
const epsg2263 = "+proj=lcc +lat_1=41.03333333333333 +lat_2=40.66666666666666 +lat_0=40.16666666666666 +lon_0=-74 +x_0=300000.0000000001 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=us-ft +no_defs'";

const daysOfWeekShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const daysOfWeek = ["sun_data", "mon_data", "tue_data", "wed_data", "thur_data", "fri_data", "sat_data"];

const timeFormat = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23"
})

//Function
function ConvertCoordinatesToLatLong(x,y){
    let x1 = parseFloat(x);
    let y1 = parseFloat(y);

    const [long, lat] = proj4(epsg2263, "EPSG:4326", [x1,y1]);
    return {longitude: long, latitude: lat};
}

//Match the sign longitude/latitude to the closest latitude/longitude in centerline_data and then store the latitude/longitude street_cleaning
async function findNearestCoordinate(longitude, latitude){
    console.log("Finding nearest coordinate");

    const result = await pool.query(`
        SELECT *,
        ST_Distance(
            geom::geography,
            ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
        ) AS distance
        FROM centerline_data
        ORDER BY distance
        LIMIT 1;
        `, [longitude, latitude]
    );

    return result.rows[0];
}

app.use(cors({
   origin: [
        "https://toriyu1.github.io",
        "http://127.0.0.1:5000",
        "http://localhost:5000"
   ],
   methods: ["GET", "POST"],
   allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({limit: '500mb'}));
app.use(express.text({type: "text/csv", limit: '500mb'}));

//Get data on streets that users have passed within the range of the users current
app.post('/getUserData', async (req, res) =>{
    try{
        console.log("Getting user data");
        const orderNumbers = req.body.orderNumbers;
        //console.log(minLatitude, maxLatitude, minLongitude, maxLongitude);
        const result = await pool.query(`
            SELECT *
            FROM street_parking_history
            WHERE order_number = ANY($1::text[])
            `, [orderNumbers]
        );
        const data = result.rows;
        const dataByOrderNumber = new Map(data.map(row => [row.order_number, row]))
        console.log("User Data:");
        console.log(dataByOrderNumber);
        res.json(Object.fromEntries(dataByOrderNumber));
    }
    catch(error){
        console.log("Error: " + error.message);
    }

/*     try{
        console.log("Getting user data");
        const {minLatitude, maxLatitude, minLongitude, maxLongitude} = req.query;
        //console.log(minLatitude, maxLatitude, minLongitude, maxLongitude);
        const result = await pool.query(`
            SELECT DISTINCT ON (location) *
            FROM user_streets_passed
            WHERE location[2] BETWEEN ${minLatitude} AND ${maxLatitude} AND location[1] BETWEEN ${minLongitude} AND ${maxLongitude} AND location IN (SELECT location FROM user_streets_passed GROUP BY location HAVING COUNT(*) >= 10)
                OR (location[4] BETWEEN ${minLatitude} AND ${maxLatitude} AND location[3] BETWEEN ${minLongitude} AND ${maxLongitude} AND location IN (SELECT location FROM user_streets_passed GROUP BY location HAVING COUNT(*) >= 10))
            `
        );
        const data = result.rows;
        console.log("User Data:");
        console.log(data);
        res.json(data);
        console.log("Test");
    }
    catch(error){
        console.log("Error: " + error.message);
    } */
})

app.post('/getStreetWithCoordinate', async (req, res) =>{
    try{
        const {latitude, longitude} = req.body;

        let results = await findNearestCoordinate(longitude,latitude);
        res.json(results);
    }
    catch(error){

    }
})

app.get('/getStreetCleaningData', async (req, res) =>{
    try{
        const {minLatitude, maxLatitude, minLongitude, maxLongitude} = req.query;
        //console.log(minLatitude, maxLatitude, minLongitude, maxLongitude);
        const result = await pool.query(`
            SELECT latitude, longitude, latitude2, longitude2, order_number, unavailable_days, time
            FROM street_cleaning
            WHERE (latitude BETWEEN ${minLatitude} AND ${maxLatitude} AND longitude BETWEEN ${minLongitude} AND ${maxLongitude})
                OR (latitude2 BETWEEN ${minLatitude} AND ${maxLatitude} AND longitude2 BETWEEN ${minLongitude} AND ${maxLongitude})
            `
        );
        const data = result.rows;
        const dataByOrderNumer = Map.groupBy(data, data => data.order_number)
        res.json(Object.fromEntries(dataByOrderNumer));
    }
    catch(error){
        console.log("Error: " + error.message);
    }
})

app.get('/getStreetOrderNumberByCoordinate', async (req, res) =>{
    try{
        const {latitude1, latitude2, longitude1, longitude2} = req.query;
                console.log(`received ${latitude1} ${latitude2} ${longitude1} ${longitude2}`)

        const result = await pool.query(`
            SELECT order_number
            FROM street_cleaning
            WHERE (latitude='${latitude1}' and latitude2='${latitude2}' AND longitude='${longitude1}' AND longitude2='${longitude2}')
            `
        );
        console.log("data: " + Object.keys(result.rows))
        const data = result.rows;
        res.json(data);
    }
    catch(error){
        console.log("Error: " + error.message);
    }
})

app.post('/getParkingInfo', async (req, res) => {
    try{
        const uid = req.body.uid;

        console.log(uid);
        
        const result = await pool.query(`
            SELECT uid
            FROM user_street_parked
            WHERE uid = $1
            `,[uid]
        );

        res.json(result.rows);
    }
    catch(error){

    }
})

app.post('/removeParkingInfo', async (req, res) => {
    try{
        const uid = req.body.uid;
        
        await pool.query(`
            DELETE
            FROM user_street_parked
            WHERE uid = $1
            `,[uid]
        );
    }
    catch(error){

    }
})

app.post('/editStreetCleaning', async (req, res) => {
    try{
    const {rows} = await pool.query(
        `SELECT sign_longitude, sign_latitude, order_number FROM street_cleaning`
    );

    console.log("Editing");

    for(let i = 0; i < rows.length; i++){
        const order_number = rows[i].order_number;
        const sign_longitude = rows[i].sign_longitude;
        const sign_latitude = rows[i].sign_latitude;

        const data = await findNearestCoordinate(sign_longitude, sign_latitude);
        const longitude = data.coordinates[0][0];
        const latitude = data.coordinates[0][1];
        const longitude2 = data.coordinates[1][0];
        const latitude2 = data.coordinates[1][1];

        await pool.query(
            `UPDATE street_cleaning
             SET longitude = $1, latitude = $2, longitude2 = $3, latitude2 = $4
             WHERE order_number = $5
            `, [longitude, latitude, longitude2, latitude2, order_number]
        );
    }

    console.log("Finished editing");

    } catch(error){
        console.log(error.message);
    }
})

app.post('/importUserData', async (req, res) => {
    const uid = req.body.uid; 
    const locations = new Set(req.body.locations);
    const startTime = req.body.startTime;
    const endTime = req.body.endTime;
    const date = timeFormat.formatToParts(new Date(endTime));
    const day = daysOfWeekShort.indexOf(date.find(p => p.type == "weekday").value)
    const hour = parseInt(date.find(p => p.type == "hour").value, 10);
    if(hour === "00") hour = "0";
    console.log("start time: " + startTime + " end time: " + endTime + " locations: " + locations)

    console.log(uid);
    console.log(typeof(uid));
    let count = 1;
    console.log("DAY OF WEEK: " +  daysOfWeek[day] + " DAY " + day)
    const dayOfWeek = daysOfWeek[day];
    for(const location of locations){
        //Final key (Location user parked in)
        var existingData = await pool.query(`
            SELECT ${dayOfWeek} FROM street_parking_history WHERE order_number=$1`, 
            [location]);
        console.log("Found existing data: " +JSON.stringify(existingData.rows));
        console.log("existing does not exists? " + existingData.rows.length==0);

        const existingDayData = existingData.rows.length === 0 ? {} : existingData.rows[0][dayOfWeek];
        var hourData = null;

        if (existingDayData == null || !(hour in existingDayData)) {
            hourData = {
                parking_score: 0, // Score representing parking history
                passing_score: 0, // Score representing passing history
                parking_total: 0, // Actual # of people who parked here
                passing_total: 0, // Actual # of people who passed here
                last_updated: endTime, 
            }
            console.log("Replacing existing data");
        } else {
            hourData = existingDayData[hour];
        }

        // calculate the decay ratio with a half life of 90 days, to make old data weigh less
        const decay = Math.pow(0.5, (endTime - hourData.last_updated) / (90 * 60 * 1000));
        // the user parked on this street
        if(count == locations.size){
            hourData.parking_total = Number(hourData.parking_total) + 1;
            const baseParkingScore = hourData.parking_score == 0 ? 1 : Number(hourData.parking_score);
            hourData.parking_score = (baseParkingScore * decay) + 1; 
            hourData.passing_score = Number(hourData.passing_score) * decay;
        }
        else{
            hourData.passing_total = Number(hourData.passing_total) + 1;
            const basePassingScore = hourData.passing_score == 0 ? 1 : Number(hourData.passing_score);
            hourData.passing_score = (basePassingScore * decay) + 1; 
            hourData.parking_score = Number(hourData.parking_score) * decay;
            count++;
        }

        hourData.last_updated = endTime;
        console.log(JSON.stringify(hourData))
        const query = await pool.query(
        `INSERT INTO street_parking_history (order_number, ${daysOfWeek[day]})
            VALUES ($1, jsonb_build_object($2::text, $3::jsonb))
            ON CONFLICT (order_number)
            DO UPDATE SET ${daysOfWeek[day]} = COALESCE(street_parking_history.${daysOfWeek[day]}, '{}'::jsonb) 
                                            || jsonb_build_object($2::text, $3::jsonb)
        `, [location, hour, hourData]     
    ); 
    }
});

app.post('/importCenterlineData', async (req, res) => {
    const info = req.body.split("\n");
    try{
        console.log("Import coordinates");
        for(let i = 1; i < info.length; i++){
            const the_geom = info[i].match(/MULTILINESTRING \(\((.*?)\)\)/);
            if(the_geom){
                let coordinateString = the_geom[1];
                let str = coordinateString
                    .replace(/[()]/g, "")
                    .split(",").map(x => x.trim().split(/\s+/).map(Number));

                const query = await pool.query(
                    `INSERT INTO centerline_data (coordinates)
                        VALUES ($1)
                        `, [str]     
                );
            }
        }
        console.log("Finished importing coordinates");
    } catch(error){
        console.log(error.message);
    }
})

//Import data into street_cleaning database
app.post('/import', async (req, res) => {
    const streetCleaningInfo = req.body;

    try{
        //Filter data to only get the tables where sign_description mentions "NO PARKING"
        console.log("Import street cleaning data");
/*         const streetCleaningInfo = info.filter(row => 
            String(row?.["sign_description"] ?? "").includes("NO PARKING")
        ); */
       


        //Populate the street_cleaning database
        for(let i = 0; i < streetCleaningInfo.length; i++){
            const str = streetCleaningInfo[i].sign_description
            const order_number = streetCleaningInfo[i].order_number;
          
/*             //Check if order_number already exists in the database
            const result = await pool.query(
                "SELECT EXISTS (SELECT 1 FROM street_cleaning WHERE order_number = $1) AS exists",
                [order_number]
            );

            //order_number already exists in the database, skip to next data
            if(result.rows[0].exists){ 
                continue
            } */

            let sign_longitude = streetCleaningInfo[i].sign_x_coord;
            let sign_latitude = streetCleaningInfo[i].sign_y_coord;

            //sign_longitude/sign_latitude is empty, search for the value by looking at other data containign the same order_number
/*             if(sign_longitude == "" || sign_latitude == ""){
                const result = info.find(row =>
                    row.order_number = order_number && row.sign_x_coord != "" && row.sign_y_coord != ""
                )
                sign_longitude = result.sign_x_coord;
                sign_latitude = result.sign_y_coord;
            } */

            //Convert Coordinates
            const latNLong = ConvertCoordinatesToLatLong(sign_longitude, sign_latitude);
            sign_longitude = latNLong.longitude
            sign_latitude = latNLong.latitude;

            const unavailableDays = str.match(/NO\s+PARKING\s+ANYTIME|NO\s+PARKING(?!.*\b(?:MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY|MON|TUE|TUES|WED|THU|THURS|FRI|SAT|SUN)\b)|(?<=NO\s+PARKING.*)\b(?:MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY|MON|TUE|TUES|WED|THU|THURS|FRI|SAT|SUN)(?:\s*(?:-|THRU)\s*(?:MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY|MON|TUE|TUES|WED|THU|THURS|FRI|SAT|SUN))?\b/gi);
            const time = str.match(/((?:\d{1,2}(?::\d{2})?(?:AM|PM)?|NOON|MIDNIGHT))(?:\s*-\s*|\s+TO\s+|\s+)((?:\d{1,2}(?::\d{2})?(?:AM|PM)|NOON|MIDNIGHT))/i);
            const side = streetCleaningInfo[i].side_of_street;
            const borough = streetCleaningInfo[i].borough;
            const fromStreet = streetCleaningInfo[i].from_street;
            const toStreet = streetCleaningInfo[i].to_street;
            const onStreet = streetCleaningInfo[i].on_street;

            const query = await pool.query(
                `INSERT INTO street_cleaning (order_number, sign_longitude, sign_latitude, unavailable_days, time, side, borough, from_street, to_street, on_street)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                `, [order_number, sign_longitude, sign_latitude, unavailableDays, time, side, borough, fromStreet, toStreet, onStreet]     
            );
        }

        console.log('Finished importing street cleaning data');
        res.json({
            success: true}
        );
    }
    catch(error){
        console.log(error.message);
    }
})

const batchSize = 1000;
 
app.post('/newImport', async (req, res) => {
})

app.listen(PORT, '0.0.0.0', () => {
    console.log("Server is now running...");
})