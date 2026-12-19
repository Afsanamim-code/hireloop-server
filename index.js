const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv')
const {MongoClient, ServerApiVersion, ObjectId} = require('mongodb');
dotenv.config()
const uri = process.env.MONGO_DB_URL
const app = express()
const PORT = 5000

app.use(cors());
app.use(express.json());

const logger = (req, res, next) => {
    console.log('logger middleware logged', req.params)
    next()
}

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

// const run = async() => {
//     try {
    client.connect(() => {
         console.log('connecting to MangoDB')
    }).catch(console.dir)

        const db = client.db('hireloop-db');
        const jobCollection = db.collection('jobs');
        const companyCollection = db.collection('companies');
        const usersCollection = db.collection('user');
        const applicationsCollection = db.collection('applications');
        const planCollection = db.collection('plans');
        const subscriptionCollection = db.collection('subscriptions');
        const sessionCollection = db.collection('session');

       // verification related

       const verifyToken = async(req, res, next) => {
       const authHeader = req.headers?.authorization;
       if(!authHeader) {
            return res.status(401).send({ message: "unauthorized access" });
        }
        const token = authHeader.split(' ')[1]
        if(!token) {
            return res.status(401).send({ message: "unauthorized access" })
        }
        const query = { token : token }
        const session = await sessionCollection.findOne(query);
        if (!session) {
            return res.status(401).send({
                message: "unauthorized access"
        });
        }
        const userId = session.userId;
        const userQuery = {
                _id: userId
        }
        const user = await usersCollection.findOne(userQuery);
        if (!user) {
            return res.status(401).send({
                message: "unauthorized access"
            });
        }
        //set data in the req object
        req.user = user;
         next()
        }
        
    // must be used after verifyToken middleware
     const verifySeeker = async(req, res, next) => {
            if(req.user?.role !== "seeker") {
                return res.status(403).send({ message: "forbidden access" })
            }

        next()
    };
    // must be used after verifyToken middleware
     const verifyRecruiter = async(req, res, next) => {
            if(req.user?.role !== "recruiter") {
                return res.status(403).send({ message: "forbidden access" })
            }

        next()
    };
    // must be used after verifyToken middleware
     const verifyAdmin = async(req, res, next) => {
            if(req.user?.role !== "admin") {
                return res.status(403).send({ message: "forbidden access" })
            }

        next()
    };

        
        // app.get('/api/users', async (req, res) => {
            
        //     const cursor = usersCollection.find()
        //     const result = await cursor.toArray();
        //     res.send(result);
        // })

       // job related api
        app.post('/api/jobs', async(req, res) => {
            const job = req.body
            const newJob = {
                ...job,
                createdAt: new Date()
            }
            const result = await jobCollection.insertOne(newJob);
            res.send(result);
        });

        app.get('/api/jobs/:id', async (req, res) => {
            const id = req.params.id;
            console.log("Received Job ID:", id);
            const query = {
                _id: new ObjectId(id)
            }
            const result = await jobCollection.findOne(query);
            res.send(result);
        })

        app.get('/api/jobs', async(req, res) => {
            console.log('hello', req.query)
            const page = Number(req.query.page) || 1;
            const limit = 6;
            const query = {}
            //job filter related query 
            if (req.query.search) {
                query.$or = [
                    { title: { $regex: req.query.search, $options: "i" } },
                    { companyName: { $regex: req.query.search, $options: "i" } },
                    { location: { $regex: req.query.search, $options: "i" } },
                ];
            }
            if(req.query.type) {
                query.type = req.query.type
            }
            if(req.query.category) {
                query.category = req.query.category
            }
            if(req.query.isRemote !== undefined) {
                query.isRemote = req.query.isRemote === "true";
            }

            //company related query

            if(req.query.companyId) {
                query.companyId = req.query.companyId;
            }
            if(req.query.status) {
                query.status = req.query.status;
            }

            const totalItems = await jobCollection.countDocuments(query);
            const skip = (page - 1) * limit;
            const cursor = jobCollection.find(query).skip(skip).limit(limit);
            const totalPages = Math.ceil(totalItems / limit);
            const result = await cursor.toArray();
            res.send({
                jobs: result,
                totalItems,
                totalPages,
                currentPage: page
            });
        });

       //company related apis
        app.get('/api/my/companies', async(req, res) => {
            const query = {}
            if(req.query.recruiterId) {
                query.recruiterId = req.query.recruiterId;
            }
            const result = await companyCollection.findOne(query);
            res.send(result || {});
        });
        // app.get('/api/companies', async (req, res) => {
        //     const cursor = companyCollection.find();
        //     const result = await cursor.toArray();
        //     res.send(result);
        // })

            app.get('/api/companies', verifyToken, verifyAdmin, async (req, res) => {
                const cursor = companyCollection.find();
                const result = await cursor.toArray();

                for (const company of result) {
                    const filter = {
                        companyId: company._id.toString()
                    };

                    const jobCount = await jobCollection.countDocuments(filter);
                    company.jobCount = jobCount
                }

                res.send(result);
            });


            app.get('/api/companies2', async (req, res) => {
                const pipeline = [
                    {
                        $skip: 5

                },
                {
                    $limit: 2
                }
            ];
            })

            app.get('/api/stats', async (req, res) => {
                const pipeline = [
                    {
                        $group: {
                            _id: '$type',
                            count: {
                                $sum: 1
                            }
                        }
                    },
                    {
                        $project: {
                            _id:0,
                            jobType: '$_id',
                            count:1
                        }

                    },
                    {
                        $sort: {
                            count: 1
                        }
                    }
            ];
            const cursor = jobCollection.aggregate(pipeline);
            const result = await cursor.toArray();
            res.send(result)
            });

    

        app.patch('/api/companies/:id', logger, verifyToken, verifyAdmin, async (req, res) => {
            const id = req.params.id;
            const updatedCompany = req.body;
            const filter = { _id : new ObjectId(id) }
            const updatedDoc = {
                $set: {
                    status: updatedCompany.status

                }
            }
            const result = await companyCollection.updateOne(filter, updatedDoc);
            res.send(result)
        })
        app.post('/api/companies', async(req, res) => {
            const company  = req.body
            const newCompany = {
                 ...company,
                createdAt: new Date()
            }
            const result = await companyCollection.insertOne(newCompany);
            res.send(result);
        });
        //application related apis
         app.get('/api/applications', verifyToken, verifySeeker, async(req, res) => {
            const query = {} ;
            if(req.query.applicantId ) {
                query.applicantId = req.query.applicantId;

                // check whether asking for user information or someone else
                console.log(req.user, req.query.applicantId)
                if(req.user._id.toString() !== req.query.applicantId) {
                    return res.status(403).send({ message: "forbidden access" });
                }
            }
            if(req.query.jobId ) {
                query.jobId = req.query.jobId;
            }
            const cursor = applicationsCollection.find(query);
            const result = await cursor.toArray();
            res.send(result);
        });
         app.post('/api/applications', async(req, res) => {
            const application = req.body
            const newApplication = {
                 ...application,
                createdAt: new Date()
            }
            const result = await applicationsCollection.insertOne(newApplication);
            res.send(result);
        });
        //plans
        app.get('/api/plans', async(req, res) => {
            const query = {}
            if(req.query.plan_id) {
                query.id = req.query.plan_id
            }
            const plan = await planCollection.findOne(query);
            res.send(plan);

        })
        // subscriptions

         app.post('/api/subscriptions', async(req, res) => {
            const data = req.body;
            const subInfo = {
                ...data,
                createdAt: new Date()
            }
            const result = await subscriptionCollection.insertOne(subInfo);
            // update the user plan information 
            const filter = {email:data.email}
            // update the value of the 'quantity' field to 5

            const updateDocument = {
                $set : {
                    plan:data.planId
                }
            }
            const updateResult = await usersCollection.updateOne(filter, updateDocument);

            console.log('Update Result:', updateResult);
            console.log('Subscription Data:', data);
            console.log('Plan ID:', data.planId);
            res.send(updateResult)

        })

         // await client.db('admin').command({ping: 1});
//         console.log('Pinged your deployment. You successfully connected to MongoDB!');
//     } finally {
//          //await client.close();
//     }
// }

// run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Hello World!')
})

// app.listen(PORT, () => {
//   console.log(`Example app listening on port ${PORT}`)
// })

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Example app listening on port ${PORT}`)
    })
}

module.exports = app;
