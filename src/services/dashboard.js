const newRes = {
    "mainSection": [
        {
            "event_type": "navratri",
            "event_name": "Ramjat",
            "price": "499",
            "event_image": "",
            "event_venue": "",
            "event_date": "",
            "event_id": ""
        }
    ],
    "upcoming_event": [
        {
            "event_type": "navratri",
            "event_name": "Ramjat",
            "price": "499",
            "event_image": "",
            "event_venue": "",
            "event_date": "",
            "event_id": ""
        }
    ],
    "trending_event": [
        {
            "event_type": "navratri",
            "event_name": "Ramjat",
            "price": "499",
            "event_image": "",
            "event_venue": "",
            "event_date": "",
            "event_id": ""
        }
    ],
    "popular_artists": [
        {
            "artists_name": "",
            "artists_image": "",
            "artists_type": ""
        }
    ],
    "sports_fitness": [
        {
            "event_type": "navratri",
            "event_name": "Ramjat",
            "price": "499",
            "event_image": "",
            "event_venue": "",
            "event_date": "",
            "event_id": ""
        }
    ],
    "event_organizer": [
        {
            "organizer_name": "",
            "organizer_description": "",
            "organizer_image": "",
            "organizer_events": 10
        }
    ]
}
const dashboardService = {
    get: async (user) => {
        let obj = {};
        try {
            obj = {
                success: true,
                status: 200,
                message: "Dashboard fetched.",
                data: newRes
            }
            return obj;
        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    }
};

module.exports = dashboardService;